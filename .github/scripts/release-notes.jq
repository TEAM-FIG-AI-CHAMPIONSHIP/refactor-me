# 릴리스 글의 앞부분을 만듭니다(#341). 입력은 운영의 `/api/version` 응답입니다.
# 저장소의 상수를 다시 읽지 않고 운영이 실제로 내는 값을 옮겨 적습니다.
if .version != $version then
  error("운영이 \($version) 이 아니라 \(.version) 을 내고 있습니다")
else
  [
    $summary,
    "",
    "| 항목 | 값 |",
    "| --- | --- |",
    "| 커밋 | \(.commit) |",
    "| 데이터 기준일 | \(
        if .data.asOf == null then "없음"
        elif .data.asOf.oldest == .data.asOf.newest then .data.asOf.newest
        else "\(.data.asOf.oldest) ~ \(.data.asOf.newest) (조합마다 다름)" end
      ) |",
    "| 회사와 직무 조합 | \(.data.combinations)개 |",
    "| 분석 모델 | \(.analysis.model) |",
    "| 분석 버전 | 분석 \(.analysis.analysisVersion), 프롬프트 \(.analysis.promptVersion), 카탈로그 \(.analysis.catalogVersion), 선별 \(.analysis.selectionVersion) |",
    "| 바로 앞 버전 | \(if $previous == "" then "없음 (버전을 매긴 첫 배포)" else $previous end) |",
    ""
  ] | join("\n")
end
