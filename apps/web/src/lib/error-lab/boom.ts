/**
 * 일부러 오류를 내는 함수들.
 *
 * 함수를 세 겹으로 둔 것은 Sentry 가 보여 주는 스택에서 **원본 함수 이름과 줄
 * 번호가 살아 있는지**를 보기 위해서입니다. 프로덕션 빌드는 이름을 줄이고
 * 줄을 합치므로, 소스맵이 제대로 올라가야만 아래 이름이 그대로 보입니다.
 *
 * 메시지는 경우마다 고정합니다. 같은 오류를 두 번 냈을 때 한 묶음으로
 * 모이는지 보려는 것입니다.
 */
export type LabCase =
  | "A-click-handler"
  | "B-unhandled-rejection"
  | "C-render"
  | "D-server-component"
  | "E-route-handler"
  | "F-handled";

function readEvidenceLine(labCase: LabCase): never {
  throw new Error(`error-lab ${labCase}`);
}

function selectEvidenceFiles(labCase: LabCase): never {
  return readEvidenceLine(labCase);
}

export function analyzeRepositoryForLab(labCase: LabCase): never {
  return selectEvidenceFiles(labCase);
}
