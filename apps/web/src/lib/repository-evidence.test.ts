import { describe, expect, it } from "vitest";
import {
  DEFAULT_SELECTION_LIMITS,
  detectPlatformShells,
  detectShadcnFolders,
  detectSubProjects,
  evidenceExclusionReason,
  outlineContent,
  maskPotentialSecrets,
  prepareEvidenceFiles,
  rankEvidenceFile,
  prepareRepositoryDescription,
  selectRepositoryDescriptionFile,
  listRoleFileCandidates,
  selectRepositoryEvidenceFiles,
  type RepositoryTextFile,
  type RepositoryTreeFile,
  type SelectedEvidenceFile,
} from "./repository-evidence";

function treeFile(path: string, size = 100): RepositoryTreeFile {
  return { path, size, sha: `sha-${path}`, type: "blob" };
}

function textFile(
  path: string,
  content: string,
  kind: SelectedEvidenceFile["kind"],
): RepositoryTextFile {
  return {
    ...treeFile(path, Buffer.byteLength(content)),
    content,
    kind,
    score: 50,
  };
}

describe("rankEvidenceFile", () => {
  it.each([
    "node_modules/lib/index.ts",
    "dist/server.js",
    "coverage/report.json",
    "package-lock.json",
    "public/logo.png",
    ".env.production",
    "certificates/server.pem",
    "../outside.ts",
    "/absolute.ts",
  ])(
    "excludes unsafe, generated, binary, dependency, and sensitive path %s",
    (path) => {
      expect(rankEvidenceFile(treeFile(path), "backend")).toBeNull();
    },
  );

  it("excludes non-files, unsupported formats, and oversized files", () => {
    expect(
      rankEvidenceFile({ ...treeFile("src"), type: "tree" }, "backend"),
    ).toBeNull();
    expect(rankEvidenceFile(treeFile("notes.txt"), "backend")).toBeNull();
    expect(
      rankEvidenceFile(treeFile("src/server.ts", 101), "backend", {
        maxFiles: 8,
        maxFileBytes: 100,
      }),
    ).toBeNull();
  });

  it("직무는 파일 이름이 아니라 하위 프로젝트 소유로 가린다", () => {
    // 선별 v6 에서 이름 신호(ProfilePage 는 프론트, UserController 는 백엔드)를
    // 걷어냈습니다. 이름은 그 파일이 무엇을 하는지가 아니라 어떤 종류인지만 말해서,
    // PageLayout 같은 껍데기가 세 배 큰 구현을 밀어냈습니다. 직무를 실제로 가리는
    // 것은 자기 매니페스트를 가진 디렉터리입니다.
    const subProjects = detectSubProjects([
      treeFile("web/package.json"),
      treeFile("api/build.gradle"),
    ]);
    const webFile = treeFile("web/src/Profile.tsx", 4_000);

    expect(
      rankEvidenceFile(webFile, "frontend", undefined, subProjects)!.score,
    ).toBeGreaterThan(
      rankEvidenceFile(webFile, "backend", undefined, subProjects)!.score,
    );
  });

  it("backend 폴더의 파일을 data-ai 사용자에게 깎지 않는다", () => {
    // RAG 서비스의 검색·임베딩 코드는 대개 backend/ 아래 삽니다. 폴더 이름만 보고
    // 깎으면 그 저장소의 본론이 통째로 뒤로 밀립니다.
    const subProjects = detectSubProjects([
      treeFile("backend/requirements.txt"),
      treeFile("frontend/package.json"),
    ]);
    const service = treeFile("backend/services/retrieval.py", 4_000);

    expect(
      rankEvidenceFile(service, "data-ai", undefined, subProjects)!.score,
    ).toBe(rankEvidenceFile(service, "backend", undefined, subProjects)!.score);
    expect(
      rankEvidenceFile(service, "data-ai", undefined, subProjects)!.score,
    ).toBeGreaterThan(
      rankEvidenceFile(service, "frontend", undefined, subProjects)!.score,
    );
  });

  it("같은 종류라면 두꺼운 구현이 껍데기를 앞선다", () => {
    const thin = treeFile("src/app/HomePageLayout.tsx", 1_100);
    const thick = treeFile("src/core/SurveyFunnel.tsx", 5_500);

    expect(rankEvidenceFile(thick, "frontend")!.score).toBeGreaterThan(
      rankEvidenceFile(thin, "frontend")!.score,
    );
  });

  it(".github 운영 스크립트는 깎고 배포 설정은 그대로 둔다", () => {
    // 배포·프로젝트 동기화 스크립트는 .py·.js 라 소스로 잡히고 크기까지 커서,
    // 깎지 않으면 같은 크기의 제품 코드와 나란히 섭니다. workflows 는 배포 근거입니다.
    const script = treeFile(".github/scripts/automate_playstore.py", 20_000);
    const product = treeFile("lib/screens/chat_room_screen.dart", 20_000);

    expect(rankEvidenceFile(product, "mobile")!.score).toBeGreaterThan(
      rankEvidenceFile(script, "mobile")!.score,
    );

    const workflow = rankEvidenceFile(
      treeFile(".github/workflows/deploy.yml", 2_000),
      "backend",
    )!;
    const manifests = rankEvidenceFile(
      treeFile("infra/k8s/deploy.yml", 2_000),
      "backend",
    )!;
    expect(workflow.kind).toBe("delivery");
    expect(workflow.score).toBe(manifests.score);
  });

  it("reports the exact reason used to exclude each file", () => {
    expect(evidenceExclusionReason({ ...treeFile("src"), type: "tree" })).toBe(
      "not_a_file",
    );
    expect(evidenceExclusionReason(treeFile("../outside.ts"))).toBe(
      "unsafe_path",
    );
    expect(
      evidenceExclusionReason(treeFile("src/server.ts", 101), {
        maxFiles: 8,
        maxFileBytes: 100,
      }),
    ).toBe("oversized");
    expect(evidenceExclusionReason(treeFile(".env.local"))).toBe(
      "sensitive_path",
    );
    expect(evidenceExclusionReason(treeFile("dist/server.js"))).toBe(
      "generated_or_binary",
    );
    expect(evidenceExclusionReason(treeFile("docs/notes.md"))).toBe(
      "unsupported_file_type",
    );
  });

  it("Dart 코드 생성기가 만든 파일은 근거에서 뺀다 (#340)", () => {
    // Flutter 점검(trouble-painter)에서 8칸 중 5칸이 이것이었습니다.
    for (const path of [
      "lib/models/user.g.dart",
      "lib/features/config/domain/entities/config.freezed.dart",
      "lib/core/localization/generated/l10n.dart",
      "lib/core/localization/generated/intl/messages_ko.dart",
      // 다른 생성기(#388 리뷰): mockito, auto_route, flutter_gen, protobuf
      "test/services/api_service_test.mocks.dart",
      "lib/router/app_router.gr.dart",
      "lib/gen/assets.gen.dart",
      "lib/proto/user.pb.dart",
      "lib/proto/user.pbenum.dart",
      "lib/proto/user.pbjson.dart",
      "lib/proto/user.pbgrpc.dart",
      "lib/proto/user.pbserver.dart",
    ]) {
      expect(evidenceExclusionReason(treeFile(path)), path).toBe(
        "generated_or_binary",
      );
    }
    // 이름이 g 로 끝나는 손 코드, 이름만 비슷한 폴더, 다른 언어의 generated 폴더,
    // 사람이 짠 설정과 겹칠 수 있는 `.config.dart` 는 남깁니다.
    for (const path of [
      "lib/screens/dialog.dart",
      "lib/generated_widgets/badge.dart",
      "src/generated/client.ts",
      "lib/app.config.dart",
    ]) {
      expect(evidenceExclusionReason(treeFile(path)), path).toBeNull();
    }
  });

  it("Expo 템플릿 파일은 템플릿 크기일 때만 깎는다 (#340)", () => {
    const score = (path: string, size: number) =>
      rankEvidenceFile(treeFile(path, size), "mobile")!.score;

    // SDK 52 · 53 의 이름과 SDK 54 부터의 하이픈 이름 모두 깎습니다.
    expect(score("components/ThemedText.tsx", 1_283)).toBe(
      score("components/ThemedTitle.tsx", 1_283) - 40,
    );
    expect(score("components/themed-text.tsx", 1_285)).toBe(
      score("components/themed-title.tsx", 1_285) - 40,
    );
    // 사람이 키운 파일은 깎지 않습니다.
    expect(score("components/ThemedText.tsx", 5_000)).toBe(
      score("components/ThemedTitle.tsx", 5_000),
    );
    // 사람이 짠 파일에도 흔한 템플릿 이름은 넣지 않았습니다.
    expect(score("components/Collapsible.tsx", 1_358)).toBe(
      score("components/Expandable.tsx", 1_358),
    );
  });
});

describe("selectRepositoryEvidenceFiles", () => {
  it("구현 후보가 넉넉하면 예산을 구현이 가져간다", () => {
    // 선별 v7 에서 README 와 배포 설정의 예약석을 없앴습니다. 저장소가 무엇이든
    // 두 칸이 거기 나가던 것을 멈추고, 구현 코드가 자리를 가져갑니다.
    const files = [
      treeFile("README.md"),
      treeFile("package.json", 900),
      treeFile("Dockerfile"),
      treeFile("src/server.ts", 6_000),
      treeFile("src/routes/users.ts", 5_000),
      treeFile("src/services/users.ts", 5_500),
      treeFile("src/repositories/users.ts", 4_500),
      treeFile("src/services/orders.ts", 5_200),
      treeFile("src/services/payments.ts", 4_800),
      treeFile("src/services/refunds.ts", 4_400),
      treeFile("tests/users.test.ts", 3_000),
    ];

    const selected = selectRepositoryEvidenceFiles(files, "backend");
    const counts = selected.reduce<Record<string, number>>((result, file) => {
      result[file.kind] = (result[file.kind] ?? 0) + 1;
      return result;
    }, {});

    expect(selected).toHaveLength(8);
    expect(counts).toEqual({ source: 6, manifest: 1, test: 1 });
  });

  it("구현 후보가 모자라면 배포 설정이 남은 자리를 채우고, README 는 채우지 않는다", () => {
    // 배포 설정은 예약석을 없앤 것이지 금지한 것이 아닙니다. README 는 #340 부터 근거
    // 파일 자리를 쓰지 않고 저장소 설명으로 따로 갑니다.
    const files = [
      treeFile("README.md"),
      treeFile("package.json"),
      treeFile("Dockerfile"),
      treeFile("src/server.ts", 6_000),
      treeFile("tests/users.test.ts", 3_000),
    ];

    const selected = selectRepositoryEvidenceFiles(files, "backend");

    expect(selected.map((file) => file.path)).not.toContain("README.md");
    expect(selected.map((file) => file.path)).toContain("Dockerfile");
    expect(selectRepositoryDescriptionFile(files)?.path).toBe("README.md");
  });

  it("예약 자리를 너무 작은 파일에 쓰지 않는다", () => {
    // 45바이트짜리 fastlane Gemfile 이 매니페스트 예약석을 가져가고, 정작 볼 구현이
    // 8칸 밖으로 밀리던 문제입니다(선별 v12).
    const files = [
      treeFile("Gemfile", 45),
      ...Array.from({ length: 10 }, (_, index) =>
        treeFile(`src/feature${index}/service.ts`, 5_000 + index),
      ),
    ];

    const selected = selectRepositoryEvidenceFiles(files, "backend");

    expect(selected.map((file) => file.path)).not.toContain("Gemfile");
    expect(selected).toHaveLength(8);
  });

  it("도구가 만들어 준 예제 테스트는 진짜 테스트에 자리를 내준다", () => {
    const files = [
      treeFile("app/src/test/java/ExampleUnitTest.kt", 350),
      treeFile("app/src/test/java/RunningSessionTest.kt", 4_200),
      ...Array.from({ length: 8 }, (_, index) =>
        treeFile(`src/feature${index}/service.ts`, 5_000 + index),
      ),
    ];

    const paths = selectRepositoryEvidenceFiles(files, "backend").map(
      (file) => file.path,
    );

    expect(paths).toContain("app/src/test/java/RunningSessionTest.kt");
    expect(paths).not.toContain("app/src/test/java/ExampleUnitTest.kt");
  });

  it("Flutter 가 만들어 준 위젯 테스트는 구현에 자리를 내준다", () => {
    // flutter create 의 카운터 예제(약 1KB)가 예약 자리 최소 크기를 넘어, 테스트를
    // 따로 쓰지 않은 저장소에서 테스트 자리를 가져갔습니다 — Flutter 표본 넷 중 셋.
    const files = [
      treeFile("pubspec.yaml", 1_200),
      treeFile("test/widget_test.dart", 1_072),
      ...Array.from({ length: 8 }, (_, index) =>
        treeFile(`lib/feature${index}/screen.dart`, 5_000 + index),
      ),
    ];

    const paths = selectRepositoryEvidenceFiles(files, "mobile").map(
      (file) => file.path,
    );

    expect(paths).not.toContain("test/widget_test.dart");
    expect(paths.filter((path) => path.startsWith("lib/"))).toHaveLength(7);
  });

  it("사람이 키운 widget_test.dart 는 테스트 자리에 들어온다", () => {
    // 템플릿을 지우지 않고 그 안에 진짜 테스트를 써 넣는 경우가 흔합니다(#260 리뷰).
    // 이름만 보면 이 파일까지 예약 자리에서 빠집니다.
    const files = [
      treeFile("pubspec.yaml", 1_200),
      treeFile("test/widget_test.dart", 8_000),
      ...Array.from({ length: 8 }, (_, index) =>
        treeFile(`lib/feature${index}/screen.dart`, 5_000 + index),
      ),
    ];

    const paths = selectRepositoryEvidenceFiles(files, "mobile").map(
      (file) => file.path,
    );

    expect(paths).toContain("test/widget_test.dart");
  });

  it("Expo 가 만들어 준 템플릿 테스트는 구현에 자리를 내준다 (#340)", () => {
    // create-expo-app 의 ThemedText-test.tsx(285B)가 예약 자리 최소 크기를 넘어
    // 테스트를 따로 쓰지 않은 저장소에서 테스트 자리를 가져갔습니다(Took-APP).
    const files = [
      treeFile("package.json", 1_200),
      treeFile("components/__tests__/ThemedText-test.tsx", 285),
      ...Array.from({ length: 8 }, (_, index) =>
        treeFile(`screens/feature${index}/Screen.tsx`, 5_000 + index),
      ),
    ];

    const paths = selectRepositoryEvidenceFiles(files, "mobile").map(
      (file) => file.path,
    );

    expect(paths).not.toContain("components/__tests__/ThemedText-test.tsx");
    expect(paths.filter((path) => path.startsWith("screens/"))).toHaveLength(7);
  });

  it("Dart 매니페스트가 플랫폼 폴더의 매니페스트보다 먼저 온다", () => {
    // pubspec.yaml 을 몰라서, 매니페스트 자리를 flutter create 가 만든
    // android/build.gradle 이 가져갔습니다.
    const files = [
      treeFile("pubspec.yaml", 1_200),
      treeFile("pubspec.lock", 30_000),
      treeFile("android/build.gradle", 322),
      treeFile("ios/Runner/AppDelegate.swift", 400),
      ...Array.from({ length: 8 }, (_, index) =>
        treeFile(`lib/feature${index}/screen.dart`, 5_000 + index),
      ),
    ];

    const paths = selectRepositoryEvidenceFiles(files, "mobile").map(
      (file) => file.path,
    );

    expect(paths).toContain("pubspec.yaml");
    expect(paths).not.toContain("android/build.gradle");
    expect(paths).not.toContain("pubspec.lock");
  });

  it("크로스플랫폼 앱의 플랫폼 폴더는 앱을 감싸는 껍데기로 본다", () => {
    // windows/runner/win32_window.cpp(8.5KB) 가 크기 점수로 제품 코드와 나란히
    // 섰습니다. 최상위에 플랫폼 폴더가 둘 이상이면 그 안은 도구가 만든 껍데기입니다.
    const files = [
      treeFile("pubspec.yaml", 1_200),
      treeFile("ios/Runner/AppDelegate.swift", 400),
      treeFile("windows/runner/win32_window.cpp", 8_534),
      treeFile("linux/my_application.cc", 4_450),
      treeFile("lib/screens/recipe_screen.dart", 6_000),
      treeFile("lib/screens/sign_in_screen.dart", 6_000),
      treeFile("lib/screens/search_screen.dart", 6_000),
    ];

    const paths = selectRepositoryEvidenceFiles(files, "mobile", {
      maxFiles: 3,
      maxFileBytes: 100_000,
    }).map((file) => file.path);

    expect(paths).toContain("lib/screens/recipe_screen.dart");
    expect(paths).toContain("lib/screens/sign_in_screen.dart");
    expect(paths).not.toContain("windows/runner/win32_window.cpp");
  });

  it("플랫폼 폴더 안의 배포 설정은 깎지 않는다", () => {
    // 바로 위 .github 감점과 같은 예외입니다. 배포 설정은 어디 있든 배포 근거입니다.
    const files = [
      treeFile("pubspec.yaml", 1_200),
      treeFile("android/app/build.gradle", 1_000),
      treeFile("ios/Runner/AppDelegate.swift", 400),
    ];
    const makefile = treeFile("ios/Makefile", 900);
    const shells = detectPlatformShells([...files, makefile]);

    expect(
      rankEvidenceFile(makefile, "mobile", undefined, [], shells)!.score,
    ).toBe(rankEvidenceFile(makefile, "mobile")!.score);
  });

  it.each([
    [
      "최상위에 앱 매니페스트가 없으면 — 네이티브 앱 둘을 한 저장소에 둔 경우",
      ["android/app/src/main/java/Feed.kt", "ios/App/FeedView.swift"],
    ],
    [
      "플랫폼 폴더가 하나뿐이면",
      ["package.json", "android/app/src/main/java/Feed.kt", "src/App.tsx"],
    ],
  ])("%s 플랫폼 폴더를 껍데기로 보지 않는다", (_, paths) => {
    const files = paths.map((path) => treeFile(path, 6_000));
    const feed = files.find((file) => file.path.endsWith("Feed.kt"))!;

    const selected = selectRepositoryEvidenceFiles(files, "mobile");

    expect(selected.find((file) => file.path === feed.path)?.score).toBe(
      rankEvidenceFile(feed, "mobile")!.score,
    );
  });

  it("예약 자리를 못 쓸 뿐 작은 매니페스트를 금지하지는 않는다", () => {
    // 금지가 아니라 예약 해제입니다. 후보가 모자란 저장소에서는 여전히 들어옵니다.
    const files = [treeFile("Gemfile", 45), treeFile("src/app.rb", 5_000)];

    const selected = selectRepositoryEvidenceFiles(files, "backend");

    expect(selected.map((file) => file.path)).toContain("Gemfile");
  });

  it("프레임워크가 만들어 준 진입점을 뒤로 보낸다", () => {
    // django-board 는 8칸 중 넷을 이런 파일이 가져가고 polls/models.py 와
    // polls/forms.py 가 밀려났습니다. 크기가 같아 알파벳순으로 정해지던 자리입니다.
    const files = [
      treeFile("manage.py", 661),
      treeFile("board/asgi.py", 387),
      treeFile("board/wsgi.py", 387),
      treeFile("polls/apps.py", 142),
      treeFile("polls/models.py", 312),
      treeFile("polls/forms.py", 267),
      treeFile("polls/views.py", 1_868),
    ];

    const paths = selectRepositoryEvidenceFiles(files, "backend", {
      maxFiles: 3,
      maxFileBytes: 100_000,
    }).map((file) => file.path);

    expect(paths).toContain("polls/views.py");
    expect(paths).toContain("polls/models.py");
    expect(paths).toContain("polls/forms.py");
  });

  it("사람이 손대는 프레임워크 파일까지 밀어내지는 않는다", () => {
    // settings.py 와 admin.py 는 목록에 넣지 않았습니다 — 실제로 작성하는 파일이고,
    // 비어 있으면 크기 점수가 알아서 밀어냅니다.
    const files = [
      treeFile("board/settings.py", 3_391),
      treeFile("manage.py", 661),
      treeFile("polls/views.py", 1_868),
    ];

    const paths = selectRepositoryEvidenceFiles(files, "backend", {
      maxFiles: 2,
      maxFileBytes: 100_000,
    }).map((file) => file.path);

    expect(paths).toContain("board/settings.py");
    expect(paths).not.toContain("manage.py");
  });

  it("is deterministic when scores tie", () => {
    const files = [
      treeFile("src/z.ts"),
      treeFile("src/a.ts"),
      treeFile("src/m.ts"),
    ];
    const first = selectRepositoryEvidenceFiles(files, "unknown", {
      maxFiles: 2,
      maxFileBytes: 1_000,
    });
    const second = selectRepositoryEvidenceFiles(
      [...files].reverse(),
      "unknown",
      {
        maxFiles: 2,
        maxFileBytes: 1_000,
      },
    );

    expect(first.map((file) => file.path)).toEqual(["src/a.ts", "src/m.ts"]);
    expect(second).toEqual(first);
  });

  it("fills a missing category with source evidence before a second README", () => {
    const selected = selectRepositoryEvidenceFiles(
      [
        treeFile("README.md"),
        treeFile("examples/README.md"),
        treeFile("src/server.ts"),
        treeFile("src/routes.ts"),
        treeFile("src/service.ts"),
        treeFile("src/repository.ts"),
      ],
      "backend",
      { maxFiles: 5, maxFileBytes: 1_000 },
    );

    expect(selected.map((file) => file.path)).toContain("src/repository.ts");
    expect(selected.map((file) => file.path)).not.toContain(
      "examples/README.md",
    );
    expect(
      rankEvidenceFile(treeFile("examples/router.ts"), "backend")!.score,
    ).toBeLessThan(
      rankEvidenceFile(treeFile("lib/router.ts"), "backend")!.score,
    );
  });

  it("does not treat a package named example as an examples folder (#340)", () => {
    const packaged = "src/main/java/com/example/smartair/service/RoomService.java";
    expect(rankEvidenceFile(treeFile(packaged), "backend")!.score).toBe(
      rankEvidenceFile(
        treeFile("src/main/java/com/smartair/shop/service/RoomService.java"),
        "backend",
      )!.score,
    );
    expect(
      rankEvidenceFile(
        treeFile("src/main/java/example/RoomService.java"),
        "backend",
      )!.score,
    ).toBeLessThan(rankEvidenceFile(treeFile(packaged), "backend")!.score);

    const selected = selectRepositoryEvidenceFiles(
      [
        treeFile("src/main/java/com/example/app/service/BigService.java", 9_000),
        treeFile(
          "src/main/java/com/example/app/scheduler/ReportScheduler.java",
          600,
        ),
      ],
      "backend",
      { maxFiles: 1, maxFileBytes: 100_000 },
      {
        roleFileRules: [
          { experience: "스케줄 작업", folders: ["scheduler"], fileNames: [] },
        ],
      },
    );
    expect(selected.map((file) => file.path)).toEqual([
      "src/main/java/com/example/app/scheduler/ReportScheduler.java",
    ]);
  });

  it("ranks mock data tables below implementation of the same size (#340)", () => {
    const score = (path: string) =>
      rankEvidenceFile(treeFile(path, 13_000), "mobile")!.score;
    const implementation = score("data/repository/LocationRepository.kt");

    expect(score("data/repository/mock/MockLocationData.kt")).toBe(
      implementation - 25,
    );
    expect(score("lib/mock/mock_user_data.dart")).toBe(implementation - 25);
    // MSW 핸들러와 가짜 구현은 사람이 짠 코드라 깎지 않습니다.
    expect(score("src/features/study/mocks/handlers.ts")).toBe(
      score("src/features/study/api/handlers.ts"),
    );
    expect(score("data/source/remote/MockAuthDataSource.kt")).toBe(
      score("data/source/remote/RealAuthDataSource.kt"),
    );
  });

  it("treats Package.swift as a manifest so iOS repositories fill the manifest slot (#340)", () => {
    expect(
      rankEvidenceFile(treeFile("Tuist/Package.swift", 900), "mobile")!.kind,
    ).toBe("manifest");
    expect(
      rankEvidenceFile(treeFile("Projects/App/Project.swift", 500), "mobile")!
        .kind,
    ).toBe("source");

    const selected = selectRepositoryEvidenceFiles(
      [
        treeFile("Tuist/Package.swift", 900),
        ...Array.from({ length: 8 }, (_, index) =>
          treeFile(`Projects/App/Sources/Screen${index}.swift`, 9_000 + index),
        ),
      ],
      "mobile",
    );
    expect(selected.map((file) => file.path)).toContain("Tuist/Package.swift");
  });

  it("does not penalize Next.js server handlers in a frontend sub-project for backend (#340)", () => {
    const files = [
      treeFile("apps/web/package.json"),
      treeFile("apps/web/src/app/api/analysis/route.ts", 9_000),
      treeFile("apps/web/src/components/Form.tsx", 9_000),
      treeFile("pipeline/src/convert.py", 9_000),
    ];
    const subProjects = detectSubProjects(files);
    expect(subProjects).toEqual([
      { directory: "apps/web", roleId: "frontend" },
    ]);
    const score = (path: string, roleId: string) =>
      rankEvidenceFile(
        treeFile(path, 9_000),
        roleId,
        DEFAULT_SELECTION_LIMITS,
        subProjects,
      )!.score;

    const handler = "apps/web/src/app/api/analysis/route.ts";
    const screen = "apps/web/src/components/Form.tsx";
    // 서버·백엔드: 핸들러는 깎지 않고, 같은 프로젝트의 화면 파일은 그대로 깎습니다.
    expect(score(handler, "backend") - score(screen, "backend")).toBe(30);
    // 데이터·AI 는 전처럼 둘 다 깎습니다.
    expect(score(handler, "data-ai")).toBe(score(screen, "data-ai"));
    // 웹 프론트엔드에서는 자기 프로젝트라 둘 다 깎지 않습니다.
    expect(score(handler, "frontend")).toBe(score(screen, "frontend"));
  });

  it("treats a pipeline folder with its own manifest as a data-ai sub-project (#340)", () => {
    const files = [
      treeFile("apps/web/package.json", 600),
      treeFile("apps/web/src/components/Form.tsx", 9_000),
      treeFile("pipeline/pyproject.toml", 600),
      treeFile("pipeline/src/convert.py", 9_000),
      // Android 의 저장소 계층 모듈은 데이터·AI 프로젝트가 아닙니다.
      treeFile("core/data/build.gradle.kts", 600),
    ];
    const subProjects = detectSubProjects(files);
    expect(subProjects).toEqual([
      { directory: "apps/web", roleId: "frontend" },
      { directory: "pipeline", roleId: "data-ai" },
    ]);

    const score = (path: string, roleId: string) =>
      rankEvidenceFile(
        files.find((file) => file.path === path)!,
        roleId,
        DEFAULT_SELECTION_LIMITS,
        subProjects,
      )!.score;
    const screen = "apps/web/src/components/Form.tsx";
    const script = "pipeline/src/convert.py";
    // 웹 프론트엔드: pipeline 의 소스와 설정 파일이 화면 쪽보다 뒤로 갑니다.
    expect(score(screen, "frontend") - score(script, "frontend")).toBe(30);
    expect(score("apps/web/package.json", "frontend")).toBeGreaterThan(
      score("pipeline/pyproject.toml", "frontend"),
    );
    // 서버·백엔드와 데이터·AI 는 서로의 폴더를 깎지 않습니다.
    expect(score(script, "backend")).toBe(score(script, "data-ai"));
    expect(score(script, "backend") - score(screen, "backend")).toBe(30);
  });

  it("does not treat a local Swift package as a sub-project (#394 리뷰)", () => {
    // iOS 앱이 모듈을 로컬 Swift 패키지로 나눈 모습입니다. `API` 는 하위 프로젝트 힌트
    // 낱말이지만, 이 모듈은 서버가 아니라 앱의 통신 계층입니다.
    const files = [
      treeFile("Tuist/Package.swift", 600),
      treeFile("Modules/API/Package.swift", 600),
      treeFile("Modules/API/Sources/APIClient.swift", 9_000),
      treeFile("Modules/Core/Package.swift", 600),
      treeFile("Modules/Core/Sources/Store.swift", 9_000),
      treeFile("App/Sources/HomeView.swift", 9_000),
    ];
    const subProjects = detectSubProjects(files);
    expect(subProjects).toEqual([]);
    const score = (path: string) =>
      rankEvidenceFile(
        files.find((file) => file.path === path)!,
        "mobile",
        DEFAULT_SELECTION_LIMITS,
        subProjects,
      )!.score;
    expect(score("Modules/API/Sources/APIClient.swift")).toBe(
      score("Modules/Core/Sources/Store.swift"),
    );
  });

  it("gives backend one slot for endpoint files and one for the rest of its list (#340)", () => {
    // job-trend-mcp 의 모습입니다. 큰 수집 파일이 8칸을 채우고, 작은 REST API 와
    // 스케줄러는 크기 점수로는 들어오지 못합니다.
    const files = [
      ...["jobkorea", "saramin", "wanted", "rallit", "jumpit", "adzuna"].flatMap(
        (site, index) => [
          treeFile(`src/crawlers/${site}/parser.py`, 25_000 + index),
          treeFile(`src/crawlers/${site}/crawler.py`, 20_000 + index),
        ],
      ),
      treeFile("src/api/app.py", 3_800),
      treeFile("src/scheduler/collect_scheduler.py", 3_000),
      treeFile("pyproject.toml", 900),
      treeFile("tests/test_parser.py", 9_000),
    ];

    const backend = selectRepositoryEvidenceFiles(files, "backend").map(
      (file) => file.path,
    );
    expect(backend).toHaveLength(8);
    expect(backend).toContain("src/api/app.py");
    expect(backend).toContain("src/scheduler/collect_scheduler.py");
    // 설정 · 테스트 자리는 그대로이고, 줄어드는 것은 소스 자리입니다.
    expect(backend).toContain("pyproject.toml");
    expect(backend).toContain("tests/test_parser.py");

    // 엔드포인트 칸은 서버·백엔드에만 있습니다.
    const dataAi = selectRepositoryEvidenceFiles(files, "data-ai").map(
      (file) => file.path,
    );
    expect(dataAi).not.toContain("src/api/app.py");
  });

  it("gives mobile one slot for push and permission files besides repository implementations (#408)", () => {
    // 17th-team6-android 의 모습입니다. 저장소 구현 파일이 푸시 · 권한 파일보다 커서,
    // 한 목록일 때는 직무 칸을 늘 저장소 구현이 가져갔습니다.
    const repository = "data/src/main/java/app/data/repository";
    const fcm = "background/src/main/java/app/fcm/FcmService.kt";
    const files = [
      ...Array.from({ length: 6 }, (_, index) =>
        treeFile(
          `presentation/src/main/java/app/feature${index}/Screen.kt`,
          30_000 + index,
        ),
      ),
      treeFile(`${repository}/RunningSessionRepositoryImpl.kt`, 9_000),
      treeFile(`${repository}/FeedRepositoryImpl.kt`, 8_000),
      treeFile(fcm, 6_000),
      treeFile("build.gradle.kts", 900),
      treeFile("app/src/test/java/app/FeedViewModelTest.kt", 5_000),
    ];

    const mobile = selectRepositoryEvidenceFiles(files, "mobile").map(
      (file) => file.path,
    );
    expect(mobile).toHaveLength(8);
    expect(mobile).toContain(`${repository}/RunningSessionRepositoryImpl.kt`);
    expect(mobile).toContain(fcm);
    // 설정 · 테스트 자리는 그대로이고, 줄어드는 것은 소스 자리입니다.
    expect(mobile).toContain("build.gradle.kts");
    expect(mobile).toContain("app/src/test/java/app/FeedViewModelTest.kt");

    // 둘째 칸은 모바일에서만 이 파일을 받습니다.
    const frontend = selectRepositoryEvidenceFiles(files, "frontend").map(
      (file) => file.path,
    );
    expect(frontend).not.toContain(fcm);
  });

  it("does not give a role file slot to a file under a bench folder (#399 리뷰)", () => {
    // rpchat-backend 의 모습입니다. 엔드포인트는 목록에 없는 `routes/` 에 있고,
    // `Router` 로 끝나는 파일은 쓰지 않는 벤치 코드뿐입니다.
    const files = [
      ...Array.from({ length: 8 }, (_, index) =>
        // 폴더를 나눠 형제 감쇠가 걸리지 않게 합니다.
        treeFile(`apps/server/src/feature${index}/service.ts`, 20_000 + index),
      ),
      treeFile("bench/retired/triggerSupply/retiredRouter.ts", 6_000),
      treeFile("bench/partyBench/run-bench-latency.ts", 6_000),
    ];
    const bench = "bench/retired/triggerSupply/retiredRouter.ts";

    const selected = selectRepositoryEvidenceFiles(files, "backend").map(
      (file) => file.path,
    );
    expect(selected).not.toContain(bench);

    // 점수는 깎지 않습니다. 벤치 코드는 재고 고쳐 봤다는 근거라 나머지 칸에서는
    // 지금처럼 점수로 겨룹니다.
    expect(rankEvidenceFile(treeFile(bench, 6_000), "backend")!.score).toBe(
      rankEvidenceFile(treeFile("tools/retiredRouter.ts", 6_000), "backend")!
        .score,
    );
  });

  it("테스트 파일이 뽑혀도 같은 이름의 본체를 변종으로 거르지 않는다 (#340)", () => {
    // refactor-me 에서 `github-repository.test.ts` 가 테스트 자리에 먼저 들어가자
    // 본체 `github-repository.ts` 가 상위 40개 후보에서 빠졌습니다.
    const body = "src/lib/github-repository.ts";
    const test = "src/lib/github-repository.test.ts";
    const selected = selectRepositoryEvidenceFiles(
      [
        ...Array.from({ length: 10 }, (_, index) =>
          treeFile(`src/feature${index}/service.ts`, 20_000 + index),
        ),
        treeFile(body, 9_000),
        treeFile(test, 5_000),
        // 판본 꼬리표만 다른 파일은 지금처럼 하나만 뽑습니다.
        treeFile("src/lib/github-repository_old.ts", 8_000),
      ],
      "backend",
      { ...DEFAULT_SELECTION_LIMITS, maxFiles: 40 },
    ).map((file) => file.path);

    expect(selected).toContain(test);
    expect(selected).toContain(body);
    expect(selected).not.toContain("src/lib/github-repository_old.ts");
  });

  describe("extra delivery file (#340)", () => {
    const sources = Array.from({ length: 10 }, (_, index) =>
      // 폴더를 나눠 형제 감쇠가 걸리지 않게 합니다.
      treeFile(`src/feature${index}/service.ts`, 20_000 + index),
    );
    const extraOf = (files: RepositoryTreeFile[], options = {}) =>
      selectRepositoryEvidenceFiles(
        files,
        "backend",
        DEFAULT_SELECTION_LIMITS,
        options,
      ).filter((file) => file.extra);

    it("sends one delivery file on top of the eight slots", () => {
      const selected = selectRepositoryEvidenceFiles(
        [...sources, treeFile(".github/workflows/ci.yml", 1_200)],
        "backend",
      );

      expect(selected).toHaveLength(DEFAULT_SELECTION_LIMITS.maxFiles + 1);
      expect(selected.filter((file) => !file.extra)).toHaveLength(8);
      expect(selected.at(-1)).toMatchObject({
        path: ".github/workflows/ci.yml",
        kind: "delivery",
        extra: true,
      });
    });

    it("prefers a deploy workflow, then a check workflow, over file name order", () => {
      const deploy = treeFile(".github/workflows/prod-deploy.yml", 900);
      const check = treeFile(".github/workflows/be-ci.yml", 5_000);
      const housekeeping = treeFile(
        ".github/workflows/add-project-to-issue.yml",
        9_000,
      );

      expect(
        extraOf([...sources, housekeeping, check, deploy]).map(
          (file) => file.path,
        ),
      ).toEqual([".github/workflows/prod-deploy.yml"]);
      expect(
        extraOf([...sources, housekeeping, check]).map((file) => file.path),
      ).toEqual([".github/workflows/be-ci.yml"]);
    });

    it("GitHub Pages 배포 워크플로를 검사용 워크플로보다 먼저 보낸다 (#415)", () => {
      const check = treeFile(".github/workflows/ci.yml", 5_000);

      for (const name of ["pages.yml", "api-docs-pages.yml"]) {
        const pages = treeFile(`.github/workflows/${name}`, 900);
        expect(
          extraOf([...sources, check, pages]).map((file) => file.path),
        ).toEqual([pages.path]);
      }

      // 낱말 단위로만 봅니다. `homepages-ci.yml` 은 검사용 워크플로입니다.
      const lookalike = treeFile(".github/workflows/homepages-ci.yml", 400);
      expect(
        extraOf([...sources, lookalike, check]).map((file) => file.path),
      ).toEqual([check.path]);
    });

    it("does not send housekeeping workflows or non-YAML files, and falls back to a container file", () => {
      const noise = [
        treeFile(".github/workflows/.DS_Store", 6_148),
        treeFile(".github/workflows/set-reviewers.yaml", 2_600),
        treeFile(".github/workflows/Auto_PR_Setting.yml", 2_500),
      ];

      expect(extraOf([...sources, ...noise])).toEqual([]);
      expect(
        extraOf([...sources, ...noise, treeFile("Dockerfile", 800)]).map(
          (file) => file.path,
        ),
      ).toEqual(["Dockerfile"]);
    });

    it("does not send a Makefile, which only lists commands run by hand", () => {
      // trouble-painter 에서 `make deploy` 를 배포 자동화로 읽었습니다(#340 B 다시 점검).
      const makefile = treeFile("Makefile", 1_500);

      expect(extraOf([...sources, makefile])).toEqual([]);
      expect(
        extraOf([...sources, makefile, treeFile("Dockerfile", 800)]).map(
          (file) => file.path,
        ),
      ).toEqual(["Dockerfile"]);
    });

    it("sends nothing extra when a delivery file is already in the eight slots", () => {
      const selected = selectRepositoryEvidenceFiles(
        [
          treeFile("src/server.ts", 3_000),
          treeFile("Dockerfile", 800),
          treeFile(".github/workflows/deploy.yml", 900),
        ],
        "backend",
      );

      expect(selected.some((file) => file.kind === "delivery")).toBe(true);
      expect(selected.filter((file) => file.extra)).toEqual([]);
    });

    it("skips a workflow the user did not write", () => {
      const workflow = treeFile(".github/workflows/deploy.yml", 900);
      const authoredPaths = new Set(sources.map((file) => file.path));

      expect(extraOf([...sources, workflow], { authoredPaths })).toEqual([]);
    });
  });

  describe("role file slot (#340)", () => {
    const ROUTER_RULES = [
      { experience: "라우터", folders: ["routes"], fileNames: [] },
    ];
    const limits = { maxFiles: 8, maxFileBytes: 100_000 };
    // 큰 서비스 파일 여덟 개가 여덟 칸을 다 가져가고, 작은 라우터는 밀려나는 저장소.
    const services = Array.from({ length: 8 }, (_, index) =>
      treeFile(`src/domain${index}/service.ts`, 20_000),
    );
    const files = [
      ...services,
      treeFile("src/routes/users.ts", 900),
      treeFile("src/routes/orders.ts", 1_400),
    ];
    const paths = (rules: typeof ROUTER_RULES) =>
      selectRepositoryEvidenceFiles(files, "backend", limits, {
        roleFileRules: rules,
      }).map(
        (file) => file.path,
      );

    it("selects the same files as before when the list is empty", () => {
      expect(paths([])).toEqual(
        selectRepositoryEvidenceFiles(files, "backend", limits).map(
          (file) => file.path,
        ),
      );
      expect(paths([]).some((path) => path.startsWith("src/routes/"))).toBe(
        false,
      );
    });

    it("gives one slot to the best-scoring file on the list", () => {
      const selected = paths(ROUTER_RULES);

      expect(selected).toHaveLength(8);
      expect(selected).toContain("src/routes/orders.ts");
      expect(selected).not.toContain("src/routes/users.ts");
      expect(
        selected.filter((path) => path.endsWith("/service.ts")),
      ).toHaveLength(7);
    });

    it("does not raise the score of a file on the list", () => {
      const withRules = selectRepositoryEvidenceFiles(
        files,
        "backend",
        limits,
        { roleFileRules: ROUTER_RULES },
      ).find((file) => file.path === "src/routes/orders.ts");

      expect(withRules!.score).toBe(
        rankEvidenceFile(treeFile("src/routes/orders.ts", 1_400), "backend")!
          .score,
      );
    });

    it("keeps the manifest and test slots", () => {
      const selected = selectRepositoryEvidenceFiles(
        [
          ...files,
          treeFile("package.json", 600),
          treeFile("tests/checkout.test.ts", 600),
        ],
        "backend",
        limits,
        { roleFileRules: ROUTER_RULES },
      );

      expect(selected.map((file) => file.kind).sort()).toEqual([
        "manifest",
        "source",
        "source",
        "source",
        "source",
        "source",
        "source",
        "test",
      ]);
      expect(selected.map((file) => file.path)).toContain(
        "src/routes/orders.ts",
      );
    });

    it("takes the slot from source when the file's kind has no slot of its own", () => {
      const selected = selectRepositoryEvidenceFiles(
        [
          ...services,
          treeFile(".github/workflows/deploy.yml", 1_200),
          treeFile("package.json", 600),
          treeFile("tests/checkout.test.ts", 600),
        ],
        "backend",
        limits,
        {
          roleFileRules: [
            { experience: "배포 설정", folders: ["workflows"], fileNames: [] },
          ],
        },
      );

      expect(selected.map((file) => file.kind).sort()).toEqual([
        "delivery",
        "manifest",
        "source",
        "source",
        "source",
        "source",
        "source",
        "test",
      ]);
    });

    it("does not give the slot to a file in another role's sub-project", () => {
      // `routes` 는 화면 쪽 라우터 폴더로도 흔한 이름입니다.
      const monorepo = [
        treeFile("frontend/package.json", 600),
        treeFile("backend/build.gradle", 600),
        treeFile("frontend/src/routes/PrivateRoute.tsx", 3_000),
        ...Array.from({ length: 8 }, (_, index) =>
          treeFile(`backend/src/domain${index}/Service.java`, 20_000),
        ),
      ];
      const pathsFor = (roleId: string) =>
        selectRepositoryEvidenceFiles(
          monorepo,
          roleId,
          limits,
          { roleFileRules: ROUTER_RULES },
        ).map((file) => file.path);

      expect(pathsFor("backend")).not.toContain(
        "frontend/src/routes/PrivateRoute.tsx",
      );
      expect(pathsFor("frontend")).toContain(
        "frontend/src/routes/PrivateRoute.tsx",
      );
    });

    it("does not give the slot to a file in a penalized location (#384)", () => {
      // 감점을 받고도 크기 때문에 후보 안에서 1등이 되는 문서 폴더의 예제 코드.
      const selected = selectRepositoryEvidenceFiles(
        [
          ...services,
          treeFile("docs/routes/example.ts", 60_000),
          treeFile(".specify/routes/update-agent-context.sh", 60_000),
          treeFile("src/routes/users.ts", 900),
        ],
        "backend",
        limits,
        { roleFileRules: ROUTER_RULES },
      ).map((file) => file.path);

      expect(selected).toContain("src/routes/users.ts");
      expect(selected).not.toContain("docs/routes/example.ts");
      expect(selected).not.toContain(".specify/routes/update-agent-context.sh");
    });

    it("does not give the slot to a platform shell file (#384)", () => {
      const selected = selectRepositoryEvidenceFiles(
        [
          treeFile("pubspec.yaml", 600),
          ...Array.from({ length: 8 }, (_, index) =>
            treeFile(`lib/feature${index}/screen.dart`, 20_000),
          ),
          treeFile("lib/push/push_handler.dart", 900),
          treeFile("ios/Runner/AppDelegate.swift", 60_000),
          treeFile("android/app/src/main/kotlin/MainActivity.kt", 600),
        ],
        "mobile",
        limits,
        {
          roleFileRules: [
            {
              experience: "푸시 알림 처리",
              folders: ["push"],
              fileNames: ["appdelegate"],
            },
          ],
        },
      ).map((file) => file.path);

      expect(selected).toContain("lib/push/push_handler.dart");
      expect(selected).not.toContain("ios/Runner/AppDelegate.swift");
    });

    it("keeps Next.js server handlers out of the frontend slot only (#384)", () => {
      const API_RULES = [
        { experience: "서버 통신 계층", folders: ["api"], fileNames: [] },
      ];
      const nextApp = [
        ...Array.from({ length: 8 }, (_, index) =>
          treeFile(`src/features/feature${index}/Screen.tsx`, 20_000),
        ),
        treeFile("src/pages/api/auth.ts", 3_000),
        treeFile("src/app/api/orders.ts", 3_000),
        treeFile("src/lib/api/client.ts", 900),
      ];
      const pathsFor = (roleId: string) =>
        selectRepositoryEvidenceFiles(nextApp, roleId, limits, {
          roleFileRules: API_RULES,
        }).map((file) => file.path);

      expect(pathsFor("frontend")).toContain("src/lib/api/client.ts");
      expect(pathsFor("frontend")).not.toContain("src/pages/api/auth.ts");
      expect(pathsFor("frontend")).not.toContain("src/app/api/orders.ts");
      expect(pathsFor("backend")).not.toContain("src/lib/api/client.ts");
    });

    it("does not spend the slot on a file too small to be evidence", () => {
      const selected = selectRepositoryEvidenceFiles(
        [...services, treeFile("src/routes/index.ts", 40)],
        "backend",
        limits,
        { roleFileRules: ROUTER_RULES },
      ).map((file) => file.path);

      expect(selected).not.toContain("src/routes/index.ts");
    });
  });

  describe("listRoleFileCandidates (#410)", () => {
    // 큰 화면 파일이 상위를 채우고, 직무 칸 목록(`repositoryimpl`)에 맞는 파일은 작은 저장소.
    const files = [
      ...Array.from({ length: 10 }, (_, index) =>
        treeFile(`src/s${index}/Screen.kt`, 20_000),
      ),
      treeFile("src/data/FeedRepositoryImpl.kt", 9_000),
      treeFile("src/data/AuthRepositoryImpl.kt", 600),
      treeFile("src/data/UserRepositoryImpl.kt", 3_000),
      // 예약 자리를 쓰기에는 너무 작은 파일은 직무 칸 후보가 아닙니다.
      treeFile("src/data/EmptyRepositoryImpl.kt", 100),
    ];

    it("직무 칸 후보를 점수 순으로 칸마다 정한 개수까지 돌려준다", () => {
      expect(listRoleFileCandidates(files, "mobile", 2)).toEqual([
        "src/data/FeedRepositoryImpl.kt",
        "src/data/UserRepositoryImpl.kt",
      ]);
      expect(listRoleFileCandidates(files, "mobile", 20)).toEqual([
        "src/data/FeedRepositoryImpl.kt",
        "src/data/UserRepositoryImpl.kt",
        "src/data/AuthRepositoryImpl.kt",
      ]);
    });

    it("첫 후보는 직무 칸이 실제로 고르는 파일이다", () => {
      const [first] = listRoleFileCandidates(files, "mobile", 1);
      expect(
        selectRepositoryEvidenceFiles(files, "mobile").map((file) => file.path),
      ).toContain(first);
    });

    it("목록이 둘인 직무는 칸마다 따로 센다", () => {
      const backend = [
        treeFile("src/worker/MailWorker.java", 5_000),
        treeFile("src/worker/SmsWorker.java", 4_000),
        treeFile("src/controller/UserController.java", 3_000),
        treeFile("src/controller/OrderController.java", 2_000),
      ];
      expect(listRoleFileCandidates(backend, "backend", 1)).toEqual([
        "src/worker/MailWorker.java",
        "src/controller/UserController.java",
      ]);
    });

    it("개수가 0 이거나 직무 목록이 없으면 비어 있다", () => {
      expect(listRoleFileCandidates(files, "mobile", 0)).toEqual([]);
      expect(listRoleFileCandidates(files, "unknown-role", 20)).toEqual([]);
    });
  });

  describe("authored paths (#372)", () => {
    const limits = { maxFiles: 8, maxFileBytes: 100_000 };
    const files = [
      treeFile("package.json", 600),
      treeFile("src/mine/orders.ts", 4_000),
      treeFile("tests/mine/checkout.test.ts", 2_000),
      treeFile("src/theirs/payments.ts", 20_000),
      treeFile("src/theirs/users.ts", 18_000),
    ];
    const pathsWith = (authoredPaths?: ReadonlySet<string>) =>
      selectRepositoryEvidenceFiles(files, "backend", limits, {
        authoredPaths,
      }).map((file) => file.path);

    it("selects the same files as before when no paths are given", () => {
      expect(pathsWith()).toEqual(
        selectRepositoryEvidenceFiles(files, "backend", limits).map(
          (file) => file.path,
        ),
      );
      expect(pathsWith()).toContain("src/theirs/payments.ts");
    });

    it("selects only the files the user wrote, whatever their kind", () => {
      const selected = pathsWith(
        new Set(["src/mine/orders.ts", "tests/mine/checkout.test.ts"]),
      );

      expect([...selected].sort()).toEqual([
        "src/mine/orders.ts",
        "tests/mine/checkout.test.ts",
      ]);
    });

    it("selects nothing when the user wrote no file", () => {
      expect(pathsWith(new Set())).toEqual([]);
    });

    it("ignores authored paths that are not in the tree", () => {
      expect(pathsWith(new Set(["src/gone.ts", "src/mine/orders.ts"]))).toEqual(
        ["src/mine/orders.ts"],
      );
    });

    it("still finds sub-projects from manifests a teammate wrote", () => {
      // 팀원이 만든 package.json 은 사용자가 짠 파일이 아니지만, 하위 프로젝트를
      // 찾는 데는 계속 쓰여야 합니다. 그래야 서버·백엔드 칸이 화면 라우터로 가지 않습니다.
      const monorepo = [
        treeFile("frontend/package.json", 600),
        treeFile("backend/build.gradle", 600),
        treeFile("frontend/src/routes/PrivateRoute.tsx", 3_000),
        ...Array.from({ length: 9 }, (_, index) =>
          treeFile(`backend/src/domain${index}/Service.java`, 20_000),
        ),
      ];
      const authoredPaths = new Set(
        monorepo
          .map((file) => file.path)
          .filter(
            (path) =>
              path !== "frontend/package.json" && path !== "backend/build.gradle",
          ),
      );

      const selected = selectRepositoryEvidenceFiles(
        monorepo,
        "backend",
        limits,
        {
          authoredPaths,
          roleFileRules: [
            { experience: "라우터", folders: ["routes"], fileNames: [] },
          ],
        },
      ).map((file) => file.path);

      expect(selected).toHaveLength(8);
      expect(selected).not.toContain("frontend/src/routes/PrivateRoute.tsx");
      expect(selected).not.toContain("backend/build.gradle");
    });

    it("gives the role file slot only to a file the user wrote", () => {
      const routes = [
        ...Array.from({ length: 8 }, (_, index) =>
          treeFile(`src/domain${index}/service.ts`, 20_000),
        ),
        treeFile("src/routes/theirs.ts", 5_000),
        treeFile("src/routes/mine.ts", 900),
      ];
      const authoredPaths = new Set(
        routes
          .map((file) => file.path)
          .filter((path) => path !== "src/routes/theirs.ts"),
      );

      const selected = selectRepositoryEvidenceFiles(routes, "backend", limits, {
        authoredPaths,
        roleFileRules: [
          { experience: "라우터", folders: ["routes"], fileNames: [] },
        ],
      }).map((file) => file.path);

      expect(selected).toContain("src/routes/mine.ts");
      expect(selected).not.toContain("src/routes/theirs.ts");
    });
  });
});

describe("shadcn/ui 부품 (#340)", () => {
  const registry = (folder: string, size = 2_000) =>
    ["button", "card", "dialog"].map((name) =>
      treeFile(`${folder}${name}.tsx`, size),
    );

  it("components.json 이 있는 프로젝트에서 레지스트리 이름 파일이 3개 이상 모인 폴더를 찾는다", () => {
    expect(
      detectShadcnFolders([
        treeFile("components.json"),
        ...registry("src/components/ui/"),
        // 기능마다 ui/ 를 두는 구조(FSD)의 직접 짠 파일은 한 폴더에 한두 개입니다(#388 리뷰).
        treeFile("src/features/login/ui/form.tsx"),
        treeFile("src/entities/product/ui/card.tsx"),
        treeFile("src/widgets/chat/ui/message.tsx"),
        treeFile("src/widgets/chat/ui/item.tsx"),
      ]),
    ).toEqual(new Set(["src/components/ui/"]));

    // shadcn 모노레포 템플릿은 부품을 packages/ui/src/components/ 에 둡니다(#388 리뷰).
    // components.json 이 없는 다른 앱의 폴더는 보지 않습니다.
    expect(
      detectShadcnFolders([
        treeFile("packages/ui/components.json"),
        ...registry("packages/ui/src/components/"),
        ...registry("apps/admin/src/components/ui/"),
      ]),
    ).toEqual(new Set(["packages/ui/src/components/"]));

    // components.json 이 없거나(refactor-me), 부품이 둘뿐이면 찾지 않습니다.
    expect(detectShadcnFolders(registry("src/components/ui/"))).toEqual(
      new Set(),
    );
    expect(
      detectShadcnFolders([
        treeFile("components.json"),
        ...registry("src/components/ui/").slice(0, 2),
      ]),
    ).toEqual(new Set());
  });

  it("찾은 폴더 안에서 레지스트리 이름과 같은 파일만 깎는다", () => {
    const folders = new Set(["apps/web/src/shared/ui/"]);
    const score = (path: string) =>
      rankEvidenceFile(
        treeFile(path, 5_400),
        "frontend",
        undefined,
        [],
        undefined,
        folders,
      )!.score;

    expect(score("apps/web/src/shared/ui/dialog.tsx")).toBe(
      score("apps/web/src/shared/ui/my-dialog.tsx") - 40,
    );
    // 같은 폴더의 직접 짠 대문자 이름, 찾은 폴더 밖의 같은 이름은 그대로입니다.
    expect(score("apps/web/src/shared/ui/Button.tsx")).toBe(
      score("apps/web/src/shared/ui/MyButton.tsx"),
    );
    expect(score("apps/web/src/features/login/ui/form.tsx")).toBe(
      score("apps/web/src/features/login/ui/my-form.tsx"),
    );
  });

  it("예전 레지스트리가 ui/ 에 둔 use-toast.ts 도 깎는다 (#388 리뷰)", () => {
    const files = [
      treeFile("components.json"),
      treeFile("components/ui/toast.tsx", 4_800),
      treeFile("components/ui/toaster.tsx", 800),
      treeFile("components/ui/use-toast.ts", 3_900),
    ];
    const folders = detectShadcnFolders(files);
    expect(folders).toEqual(new Set(["components/ui/"]));
    const score = (path: string) =>
      rankEvidenceFile(
        treeFile(path, 3_900),
        "frontend",
        undefined,
        [],
        undefined,
        folders,
      )!.score;
    expect(score("components/ui/use-toast.ts")).toBe(
      score("components/ui/use-notice.ts") - 40,
    );
  });

  it("shadcn 이 만든 큰 부품이 화면 파일의 자리를 가져가지 않는다", () => {
    // meetlink-fe 에서 alert-dialog.tsx(5.4KB)가 한 칸을 가져갔고 인용은 0 이었습니다.
    const dialog = "src/components/ui/alert-dialog.tsx";
    const pick = (extra: RepositoryTreeFile[]) =>
      selectRepositoryEvidenceFiles(
        [
          treeFile("package.json", 1_200),
          ...Array.from({ length: 7 }, (_, index) =>
            treeFile(`src/features/feature${index}/Screen.tsx`, 4_000 + index),
          ),
          treeFile(dialog, 5_400),
          treeFile("src/components/ui/button.tsx", 600),
          treeFile("src/components/ui/badge.tsx", 600),
          ...extra,
        ],
        "frontend",
      ).map((file) => file.path);

    expect(pick([treeFile("components.json", 400)])).not.toContain(dialog);
    // shadcn 설정이 없으면 직접 짠 부품으로 보고 그대로 둡니다(refactor-me).
    expect(pick([])).toContain(dialog);
  });
});

describe("selectRepositoryDescriptionFile (#340)", () => {
  it("맨 위에 가까운 README 를 고른다", () => {
    const files = [
      treeFile("packages/api/README.md", 4_000),
      treeFile("docs/README.md", 9_000),
      treeFile("README.md", 300),
      treeFile("src/server.ts", 6_000),
    ];

    expect(selectRepositoryDescriptionFile(files)?.path).toBe("README.md");
  });

  it("맨 위에 없으면 가장 얕은 README 를, 깊이가 같으면 경로 순으로 고른다", () => {
    const files = [
      treeFile("web/README.md"),
      treeFile("api/README.md"),
      treeFile("api/docs/README.md"),
    ];
    const reversed = [...files].reverse();

    expect(selectRepositoryDescriptionFile(files)?.path).toBe("api/README.md");
    expect(selectRepositoryDescriptionFile(reversed)?.path).toBe(
      "api/README.md",
    );
  });

  it("README 가 없거나 너무 크면 고르지 않는다", () => {
    expect(selectRepositoryDescriptionFile([treeFile("src/a.ts")])).toBeNull();
    expect(
      selectRepositoryDescriptionFile([treeFile("README.md", 5_000)], {
        maxFiles: 8,
        maxFileBytes: 1_000,
      }),
    ).toBeNull();
  });

  it("README 가 여러 개여도 근거 파일에는 하나도 들어가지 않는다", () => {
    const selected = selectRepositoryEvidenceFiles(
      [treeFile("README.md"), treeFile("docs/README.ko.md"), treeFile("a.ts")],
      "backend",
    );

    expect(selected.map((file) => file.path)).toEqual(["a.ts"]);
  });
});

describe("prepareRepositoryDescription (#340)", () => {
  it("앞부분만 줄 경계에서 자르고 잘랐다고 알린다", () => {
    const content = Array.from({ length: 50 }, (_, i) => `line ${i}`).join("\n");
    const prepared = prepareRepositoryDescription("README.md", content, 100)!;

    expect(prepared.truncated).toBe(true);
    expect(prepared.content.length).toBeLessThanOrEqual(100);
    expect(content.startsWith(prepared.content)).toBe(true);
    expect(prepared.content.endsWith("\n")).toBe(false);
  });

  it("짧으면 그대로 보낸다", () => {
    expect(prepareRepositoryDescription("README.md", "# Demo\r\nhello\n")).toEqual({
      path: "README.md",
      content: "# Demo\nhello",
      truncated: false,
    });
  });

  it("근거 파일과 같은 마스킹을 거친다", () => {
    const prepared = prepareRepositoryDescription(
      "README.md",
      'token: ghp_abcdefghijklmnopqrstuvwxyz0123456789',
    )!;

    expect(prepared.content).toContain("[REDACTED_GITHUB_TOKEN]");
    expect(prepared.content).not.toContain("ghp_abcdefghijklmnop");
  });

  it("보낼 내용이 없으면 null 이다", () => {
    expect(prepareRepositoryDescription("README.md", "  \n ")).toBeNull();
  });
});

describe("maskPotentialSecrets", () => {
  it("masks common credentials without retaining their values", () => {
    const source = [
      "AWS=AKIA1234567890ABCDEF",
      "GITHUB=ghp_abcdefghijklmnopqrstuvwxyz123456",
      "Authorization: Bearer abcdefghijklmnopqrstuvwxyz",
      'client_secret = "super-secret-value"',
      "PASSWORD=long-password-value",
      "-----BEGIN PRIVATE KEY-----",
      "private-key-material",
      "-----END PRIVATE KEY-----",
    ].join("\n");

    const masked = maskPotentialSecrets(source);

    expect(masked).toContain("[REDACTED_AWS_KEY]");
    expect(masked).toContain("[REDACTED_GITHUB_TOKEN]");
    expect(masked).toContain("Bearer [REDACTED_TOKEN]");
    expect(masked).toContain('[REDACTED_SECRET]"');
    expect(masked).toContain("PASSWORD=[REDACTED_SECRET]");
    expect(masked).toContain("[REDACTED_PRIVATE_KEY]");
    expect(masked).not.toContain("super-secret-value");
    expect(masked).not.toContain("private-key-material");
    expect(masked.match(/\n/g)).toHaveLength(source.match(/\n/g)!.length);
  });
});

describe("prepareEvidenceFiles", () => {
  it("normalizes, masks, drops binary text, and enforces both character limits", () => {
    const prepared = prepareEvidenceFiles(
      [
        textFile(
          "README.md",
          "first\r\nsecond\r\nPASSWORD=long-password-value\r\nfourth",
          "readme",
        ),
        textFile("src/server.ts", "a".repeat(50), "source"),
        textFile("src/binary.ts", "valid\0binary", "source"),
      ],
      { maxTotalCharacters: 30, maxCharactersPerFile: 20 },
    );

    expect(prepared).toHaveLength(2);
    expect(
      prepared.reduce((sum, file) => sum + file.content.length, 0),
    ).toBeLessThanOrEqual(30);
    expect(prepared.every((file) => file.content.length <= 20)).toBe(true);
    expect(prepared[0].content).not.toContain("\r");
    expect(prepared[0].content).not.toContain("long-password-value");
    expect(prepared.every((file) => file.truncated)).toBe(true);
    expect(prepared.every((file) => file.lineCount >= 1)).toBe(true);
  });
});

describe("outlineContent", () => {
  const python = [
    "import os",
    "",
    "def first():",
    "    return 1",
    "",
    ...Array.from({ length: 200 }, (_, index) => `    filler_${index} = ${index}`),
    "def last():",
    "    return 2",
    "class Late:",
    "    pass",
  ].join("\n");

  it("앞부분이 삼킨 뒤에 남은 정의를 끌어온다", () => {
    const { content, outlined } = outlineContent("a.py", python, 1_200);

    expect(outlined).toBe(true);
    // 앞부분만 잘랐다면 filler 에 묻혀 보이지 않을 정의들입니다.
    expect(content).toContain("def last():");
    expect(content).toContain("class Late:");
    expect(content).toContain("def first():");
    expect(content.length).toBeLessThanOrEqual(1_200);
  });

  it("건너뛴 구간을 표시해 이어진 코드로 오해하지 않게 한다", () => {
    const { content } = outlineContent("a.py", python, 1_200);

    expect(content).toContain("…");
  });

  it("정의를 알아보지 못하는 언어는 개요를 만들지 않는다", () => {
    expect(outlineContent("notes.conf", "a\n".repeat(5_000), 100)).toEqual({
      content: "",
      outlined: false,
    });
  });

  it("앞부분 뒤에 더 넣을 정의가 없으면 개요를 만들지 않는다", () => {
    // 이때는 앞부분 자르기와 결과가 같으므로, 굳이 불연속으로 만들 이유가 없습니다.
    const flat = ["def only():", ...Array(500).fill("    x = 1")].join("\n");

    expect(outlineContent("a.py", flat, 400).outlined).toBe(false);
  });
});
