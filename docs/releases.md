# 배포 버전 관리

운영에 무엇이 올라가 있는지 버전 번호 하나로 말할 수 있게 하는 규칙입니다(#341).

- `main` 에 머지해도 운영은 바뀌지 않습니다. 미리보기만 새로 만들어집니다.
- 운영에는 GitHub Actions 의 **Release** 를 직접 실행할 때만 올라갑니다. 이때 버전 번호가 붙습니다.
- 지금 운영에 올라간 버전은 <https://refactor-me-web.vercel.app/api/version> 에서 봅니다.
- 버전마다 바뀐 것은 저장소의 [Releases](https://github.com/TEAM-FIG-AI-CHAMPIONSHIP/refactor-me/releases) 에 남습니다.

## 버전 번호

`v1.2.3` 처럼 세 자리를 씁니다. 어느 자리를 올릴지만 사람이 고르고, 번호는 워크플로가 마지막 버전을 보고 정합니다. 첫 버전은 `v1.0.0` 입니다.

| 올릴 자리 | 언제 올리나 | 예 |
| --- | --- | --- |
| `patch` (셋째) | 버그만 고쳤고, 잘 되던 화면과 결과는 그대로일 때 | 저장소 주소 끝의 빈칸 때문에 나던 오류 수정 |
| `minor` (둘째) | 사용자가 보는 것이 달라질 때 | 화면 변경, 게시 데이터 갱신, 분석 모델이나 읽는 규칙 변경 |
| `major` (첫째) | 서비스를 쓰는 흐름이 바뀔 때. 팀 회의에서 정합니다 | 인터뷰 결과로 화면 순서를 다시 짬 |

- 둘 이상에 걸리면 더 큰 자리를 올립니다.
- 문서나 파이프라인만 바뀌었으면 올리지 않습니다. 운영에 달라지는 것이 없습니다.
- 분석, 프롬프트, 카탈로그, 선별 버전은 지금처럼 따로 올립니다. 그 넷은 저장된 분석 결과를 다시 쓸지 정하는 값입니다. 배포 버전은 그 넷까지 묶어 "그날 운영에 있던 것" 을 가리킵니다.
- `apps/web/package.json` 의 `version` 은 쓰지 않습니다.

## 새 버전 올리기

1. 올릴 변경이 모두 `main` 에 들어갔는지 봅니다.
2. [Actions 의 Release](https://github.com/TEAM-FIG-AI-CHAMPIONSHIP/refactor-me/actions/workflows/release.yml) 에서 **Run workflow** 를 누릅니다. 브랜치는 `main` 으로 둡니다.
3. 올릴 자리를 고르고, 바뀐 것을 한 줄로 적습니다. 이 줄이 변경 기록의 첫 줄이 되므로 사용자가 겪는 변화를 적습니다.
4. 실행이 끝나면 `/api/version` 의 `version` 이 새 번호인지 봅니다.

워크플로는 번호 정하기, 웹 검사, 배포, 운영 주소 확인, 기록 순서로 돕니다. 검사가 깨지면 배포하지 않고, 운영 주소가 새 버전을 내지 않으면 기록하지 않고 실패로 끝납니다.

## 변경 기록

Releases 에 버전마다 글이 하나씩 생깁니다. 위에는 적은 한 줄과 함께 커밋, 데이터 기준일, 분석 모델, 분석 버전이 표로 들어가고, 아래에는 앞 버전 뒤로 머지된 PR 목록이 붙습니다. 표의 값은 배포가 끝난 운영 주소에서 읽어 옵니다.

덧붙일 설명이 있으면 그 글을 고칩니다. 따로 `CHANGELOG.md` 를 두지 않습니다. `main` 은 PR 을 거쳐야 바뀌어서, 배포할 때마다 PR 을 하나 더 열어야 하기 때문입니다.

**Latest** 표시는 지금 운영에 있는 버전을 가리킵니다. 되돌리면 표시도 옮겨 갑니다.

## 버전 고정하기

사용자 인터뷰처럼 한동안 모두에게 같은 버전을 보여 줘야 할 때 씁니다.

- **고정**: 저장소 Settings, Secrets and variables, Actions, Variables 에서 `RELEASE_FREEZE` 를 만들고 이유와 기간을 적습니다. 예: `인터뷰 2027-01-06 ~ 01-15`
- **풀기**: `RELEASE_FREEZE` 를 지웁니다.

터미널에서는 다음 명령으로 합니다.

    gh variable set RELEASE_FREEZE --body "인터뷰 2027-01-06 ~ 01-15"
    gh variable delete RELEASE_FREEZE

고정한 동안에도 `main` 에는 평소처럼 머지할 수 있습니다. 운영에는 아래 "급한 버그 고치기" 로 만든 `patch` 만 올라가고, `main` 을 올리려 하면 Release 가 멈춥니다.

## 급한 버그 고치기

`main` 에 아직 운영에 내보내지 않을 변경이 섞여 있을 때, 버그 수정만 골라 올리는 방법입니다. 운영 버전이 `v1.1.0` 이라면 이렇게 합니다.

1. 평소처럼 PR 로 `main` 에 먼저 고칩니다. 여기서 리뷰를 받고, 다음 버전에도 수정이 남습니다.
2. 운영 버전에서 브랜치를 만들어 그 커밋만 옮깁니다.

        git fetch origin --tags
        git switch -c hotfix/짧은-영문-설명 v1.1.0
        git cherry-pick main에-머지된-커밋
        git push -u origin HEAD

3. Release 를 실행할 때 브랜치를 `hotfix/...` 로, 올릴 자리를 `patch` 로 고릅니다. `v1.1.1` 이 올라갑니다.

### 되돌린 뒤에 고칠 때

`v1.1.1` 에 문제가 있어 `v1.1.0` 으로 되돌렸다면, 브랜치는 운영에 있는 `v1.1.0` 이 아니라 **마지막 번호인 `v1.1.1` 에서** 만듭니다. `v1.1.0` 에서 만들면 Release 가 멈춥니다.

1. PR 로 `main` 에서 문제가 된 커밋을 이어서 고칩니다. 아예 없앨 때는 `git revert` 로 되돌립니다.
2. `v1.1.1` 에서 만든 `hotfix/` 브랜치에 그 커밋을 `git cherry-pick` 으로 옮기고, 위와 같이 올립니다. `v1.1.2` 가 됩니다.

`git revert` 는 `hotfix/` 브랜치가 아니라 `main` 에서 합니다. `hotfix/` 에서 따로 되돌리면 `main` 에서 고친 커밋을 옮길 때 충돌할 수 있습니다.

## 되돌리기

운영에 문제가 있으면 고치기 전에 먼저 앞 버전으로 되돌립니다.

1. Releases 에서 돌아갈 버전 번호를 봅니다.
2. [Actions 의 Rollback](https://github.com/TEAM-FIG-AI-CHAMPIONSHIP/refactor-me/actions/workflows/rollback.yml) 에서 **Run workflow** 를 누르고 번호와 이유를 적습니다.
3. 실행이 끝나면 `/api/version` 이 그 번호인지 봅니다.

그 버전의 코드와 데이터로 다시 빌드해 올립니다. 저장소에 쓰기 권한이 있으면 누구나 할 수 있고, 몇 버전 앞으로든 돌아갈 수 있습니다. 버전을 고정한 동안에도 됩니다.

Vercel 환경변수는 되돌아가지 않고 지금 값이 들어갑니다. 환경변수를 바꾼 것이 원인이면 Vercel 에서 값을 먼저 고칩니다. 같은 이유로, 환경변수를 바꾼 뒤 운영에 반영할 때도 Rollback 에 지금 버전을 적어 다시 올립니다.

### 급할 때: Actions 가 돌지 않으면

Vercel 의 `refactor.me` 프로젝트에서 **Instant Rollback** 을 누르면 다시 빌드하지 않고 바로 돌아갑니다. 다만 세 가지가 다릅니다.

- Vercel 프로젝트 소유자만 할 수 있습니다.
- 지금 쓰는 무료 요금제에서는 바로 앞 배포로만 돌아갑니다([Vercel 문서](https://vercel.com/docs/instant-rollback)).
- 누르고 나면 Vercel 이 새 배포를 운영 주소에 자동으로 연결하지 않습니다. 그래서 다음 Release 가 "운영 주소가 새 버전을 내지 않습니다" 로 실패할 수 있습니다. 그때는 Vercel 에서 새 배포를 골라 **Promote** 하면 연결되고 자동 연결도 다시 켜집니다. 그런 다음 Release 실행 화면에서 **Re-run failed jobs** 를 누릅니다.

## 배포는 됐는데 기록이 없을 때

Release 의 마지막 단계(`record`)만 실패한 경우입니다. 운영에는 새 버전이 올라가 있습니다. 먼저 **Re-run failed jobs** 를 누릅니다.

그래도 실패하면 GitHub 제한일 수 있습니다. 워크플로 파일이 `main` 과 다른 커밋에는 자동 토큰으로 릴리스를 만들 수 없어서, `hotfix/` 브랜치에서 생길 수 있습니다. 실패한 실행의 요약에 있는 글을 `notes.md` 로 저장하고, 오류에 적힌 `gh release create` 명령을 직접 실행합니다. 이때 사람의 토큰에도 `workflow` 권한이 있어야 합니다([GitHub 문서](https://docs.github.com/en/rest/releases/releases#create-a-release)). `gh auth status` 의 권한 목록에 `workflow` 가 없으면 `gh auth refresh -s workflow` 를 먼저 실행합니다.

기록을 만들지 않고 두면 다음 Release 가 같은 번호를 다시 씁니다.
