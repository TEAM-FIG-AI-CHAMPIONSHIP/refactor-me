import { describe, expect, it } from "vitest";
import { BACKEND_HTTP_FILES } from "./backend";
import { MOBILE_DEVICE_FILES } from "./mobile";
import {
  matchesRoleFile,
  roleFileRulesFor,
  roleFileSlotsFor,
  type RoleFileRule,
} from "./index";

const RULES: RoleFileRule[] = [
  { experience: "라우터", folders: ["routes", "Controllers"], fileNames: [] },
  { experience: "예약 작업", folders: [], fileNames: ["scheduler"] },
];

describe("matchesRoleFile", () => {
  it("matches the folder directly above the file", () => {
    expect(matchesRoleFile("src/routes/user.ts", RULES)).toBe(true);
    expect(matchesRoleFile("api/controllers/OrderController.java", RULES)).toBe(
      true,
    );
  });

  it("ignores folders further up the path", () => {
    // 조상 폴더 이름은 그 파일이 무엇인지 말해 주지 않습니다.
    expect(matchesRoleFile("routes/v1/helpers/format.ts", RULES)).toBe(false);
  });

  it("requires the whole folder name, not a part of it", () => {
    expect(matchesRoleFile("src/subroutes/user.ts", RULES)).toBe(false);
  });

  it("matches a word inside the file name, without the extension", () => {
    expect(matchesRoleFile("app/ReportScheduler.kt", RULES)).toBe(true);
    expect(matchesRoleFile("app/report.scheduler", RULES)).toBe(false);
  });

  it("matches a file name ending only at a word boundary (#384)", () => {
    const rules: RoleFileRule[] = [
      {
        experience: "공유 상태 설계",
        folders: [],
        fileNames: [],
        fileNameEndings: ["store"],
      },
    ];
    for (const path of [
      "src/store.ts",
      "src/cartStore.ts",
      "src/useCartStore.ts",
      "src/cart-store.ts",
      "src/cart_store.dart",
      "src/cart.store.ts",
    ]) {
      expect(matchesRoleFile(path, rules), path).toBe(true);
    }
    for (const path of [
      "src/restore.ts",
      "src/useRestore.ts",
      "src/StorePage.tsx",
      "src/restoreSession.ts",
      "src/storefront.ts",
    ]) {
      expect(matchesRoleFile(path, rules), path).toBe(false);
    }
  });

  it("matches nothing when the list is empty", () => {
    expect(matchesRoleFile("src/routes/user.ts", [])).toBe(false);
  });
});

/**
 * 실제 목록이 맞아야 할 경로와 맞으면 안 되는 경로 (#382 리뷰).
 *
 * 안 맞아야 할 경로는 목록 주석의 "넣지 않은 낱말" 에 적은 사례입니다. 누가 그 낱말을
 * 다시 넣으면 여기서 실패합니다. 맞아야 할 경로는 점검과 표본에서 직무 칸에 들어와야
 * 했던 파일입니다.
 */
describe("FRONTEND_FILES", () => {
  const rules = roleFileRulesFor("frontend");

  it.each([
    "src/lib/api/http/httpBase.ts",
    "src/shared/api/http-client.ts",
    "src/features/api/participantApi.ts",
    "src/lib/stores/useAuthStore.ts",
    "src/store/useCartStore.ts",
    "src/features/cart/cartStore.ts",
    "apps/web/src/lib/match-flow-store.ts",
    "shared/api/queries/capsule.ts",
  ])("matches %s", (path) => {
    expect(matchesRoleFile(path, rules)).toBe(true);
  });

  it.each([
    ".specify/scripts/bash/update-agent-context.sh",
    "src/engine/core/normalized-context.ts",
    "src/app/create/CreatePageClient.tsx",
    "src/pages/StorePage.tsx",
    "src/features/session/restoreSession.ts",
    "src/utils/restore.ts",
    "src/hooks/useRestore.ts",
    "src/components/atoms/Button.tsx",
    "src/layouts/AtomicLayout.tsx",
    "src/hooks/useMediaQuery.ts",
    "src/hooks/useQueryParams.ts",
    "src/hooks/useMutationObserver.ts",
    "src/types/apiTypes.ts",
  ])("does not match %s", (path) => {
    expect(matchesRoleFile(path, rules)).toBe(false);
  });
});

describe("MOBILE_FILES", () => {
  const rules = roleFileRulesFor("mobile");

  it.each([
    "data/src/main/java/com/dpm/sixpack/data/repository/RunningSessionRepositoryImpl.kt",
    "lib/features/film_roll/data/repository/film_roll_repository_impl.dart",
    "src/api/client.ts",
  ])("matches %s", (path) => {
    expect(matchesRoleFile(path, rules)).toBe(true);
  });

  // 권한 · 푸시는 둘째 칸 목록에만 있습니다(#408).
  it.each([
    "presentation/src/main/java/com/dpm/sixpack/presentation/common/util/BackgroundPermissionHandler.kt",
    "background/src/main/java/com/dpm/sixpack/fcm/FcmService.kt",
  ])("leaves %s to MOBILE_DEVICE_FILES", (path) => {
    expect(matchesRoleFile(path, rules)).toBe(false);
    expect(matchesRoleFile(path, MOBILE_DEVICE_FILES)).toBe(true);
  });
});

describe("MOBILE_DEVICE_FILES", () => {
  it.each([
    "presentation/src/main/java/com/dpm/sixpack/presentation/common/util/BackgroundPermissionHandler.kt",
    "background/src/main/java/com/dpm/sixpack/fcm/FcmService.kt",
    "utils/registerForPushNotificationsAsync.ts",
    "Projects/Data/Sources/Repository/PicturePermissionClientImpl.swift",
  ])("matches %s", (path) => {
    expect(matchesRoleFile(path, MOBILE_DEVICE_FILES)).toBe(true);
  });

  it.each([
    "lib/screens/notification_screen.dart",
    "ios/Runner/AppDelegate.swift",
    "lib/features/chat/messaging_screen.dart",
    "app/src/main/java/com/example/settings/PushSettingsScreen.kt",
    "data/src/main/java/com/dpm/sixpack/data/repository/RunningSessionRepositoryImpl.kt",
  ])("does not match %s", (path) => {
    expect(matchesRoleFile(path, MOBILE_DEVICE_FILES)).toBe(false);
  });
});

describe("BACKEND_FILES", () => {
  const rules = roleFileRulesFor("backend");

  it.each([
    "src/main/java/liveklass/notification/dispatch/NotificationDispatchWorker.java",
    "apps/server/src/model/queue.ts",
    "src/main/java/com/example/smartair/service/airQualityService/scheduler/ReportGenerationScheduler.java",
    "backend/src/main/java/withoutc/chongchong/auth/config/SecurityConfig.java",
    "src/main/kotlin/depromeet/hotsix/obrit/global/config/AdminSecurityConfig.kt",
    "src/main/java/com/example/smartair/service/mqttService/MqttReceiveService.java",
  ])("matches %s", (path) => {
    expect(matchesRoleFile(path, rules)).toBe(true);
  });

  it.each([
    "backend/sokdak/src/test/java/com/wooteco/sokdak/member/controller/MemberControllerTest.java",
    "src/routes/index.js",
    "apps/server/migrations/0001_init.sql",
    "src/main/kotlin/depromeet/hotsix/obrit/global/exception/GlobalExceptionHandler.kt",
    "src/jobs/posting_parser.py",
  ])("does not match %s", (path) => {
    expect(matchesRoleFile(path, rules)).toBe(false);
  });
});

describe("DATA_AI_FILES", () => {
  const rules = roleFileRulesFor("data-ai");

  it.each([
    "pipeline/src/career_compass_pipeline/analysis_validation.py",
    "scripts/quality_gate.py",
    "scripts/data_quality_report.py",
    "src/locoagent/prompt_prefix.py",
    "app/prompts/system.py",
  ])("matches %s", (path) => {
    expect(matchesRoleFile(path, rules)).toBe(true);
  });

  it.each([
    // 이미 크기 점수로 들어오는 수집 파일은 목록에 넣지 않았습니다.
    "src/crawlers/jobkorea/crawler.py",
    "src/extract/get_players.py",
    // movie-recsys 에서 정답 `models.py` 를 밀어낸 학습 스크립트입니다.
    "src/train.py",
    // `gate` 를 넣지 않은 이유입니다.
    "src/components/navigate.ts",
    "src/aggregate.py",
    // documind-rag 에서 재현율이 같아 넣지 않았습니다.
    "backend/services/retrieval.py",
  ])("does not match %s", (path) => {
    expect(matchesRoleFile(path, rules)).toBe(false);
  });
});

describe("BACKEND_HTTP_FILES", () => {
  it.each([
    "src/api/app.py",
    "backend/src/main/java/withoutc/chongchong/notice/controller/NoticeController.java",
    "src/main/kotlin/depromeet/hotsix/obrit/home/HomeController.kt",
    "src/users/userRouter.ts",
  ])("matches %s", (path) => {
    expect(matchesRoleFile(path, BACKEND_HTTP_FILES)).toBe(true);
  });

  it.each([
    // Swagger 설명만 담은 인터페이스는 엔드포인트 구현이 아닙니다.
    "src/main/java/com/example/smartair/controller/deviceController/ThinQControllerDocs.java",
    // 재현율은 같고 낭비만 늘어 넣지 않은 폴더입니다.
    "src/routes/users.js",
    // `server` 를 넣지 않은 이유입니다. `api/app.py` 를 이깁니다.
    "src/mcp_server/server.py",
    "src/api/v1/handlers/users.py",
  ])("does not match %s", (path) => {
    expect(matchesRoleFile(path, BACKEND_HTTP_FILES)).toBe(false);
  });
});

describe("roleFileSlotsFor", () => {
  it("gives backend a second slot for HTTP endpoint files", () => {
    expect(roleFileSlotsFor("backend")).toEqual([
      roleFileRulesFor("backend"),
      BACKEND_HTTP_FILES,
    ]);
  });

  it("gives mobile a second slot for permission and push files (#408)", () => {
    expect(roleFileSlotsFor("mobile")).toEqual([
      roleFileRulesFor("mobile"),
      MOBILE_DEVICE_FILES,
    ]);
  });

  it("gives every other role one slot with its own list", () => {
    for (const roleId of ["frontend", "data-ai", "unknown"]) {
      expect(roleFileSlotsFor(roleId)).toEqual([roleFileRulesFor(roleId)]);
    }
  });
});

describe("roleFileRulesFor", () => {
  it("returns a list for every role and an empty one for unknown roles", () => {
    for (const roleId of ["backend", "frontend", "mobile", "data-ai"]) {
      expect(Array.isArray(roleFileRulesFor(roleId))).toBe(true);
    }
    expect(roleFileRulesFor("unknown")).toEqual([]);
    expect(roleFileRulesFor("constructor")).toEqual([]);
  });
});
