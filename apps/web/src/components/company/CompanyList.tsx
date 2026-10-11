"use client";

import { useState } from "react";
import type { Company } from "@/types/data";
import { CompanyMark } from "./CompanyMark";
import {
  ArrowRightIcon,
  BuildingIcon,
  SearchIcon,
} from "@/components/ui/icons";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cardStyle } from "@/components/ui/Card";
import { cn } from "@/lib/cn";
import { filterCompanies, type CompanyFilter } from "@/lib/company-filter";
import { routes } from "@/lib/routes";

const COMPANIES_PER_PAGE = 12;

/**
 * S1 회사 목록. 한 페이지에 12곳을 보여주고, 선택한 회사의 직무를 옆에 펼칩니다.
 * 회사 이름과 직무 조합은 코드에 없습니다 — 전부 data/index.json 에서 옵니다.
 * 직무 필터의 이름과 순서는 data/role-catalog.json 에서 옵니다.
 */
export function CompanyList({
  companies,
  roles,
}: {
  companies: Company[];
  roles: { id: string; label: string }[];
}) {
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string | null>(null);

  const filteredCompanies = filterCompanies(companies, {
    query: searchQuery,
    role: roleFilter,
  });
  const totalPages = Math.max(
    1,
    Math.ceil(filteredCompanies.length / COMPANIES_PER_PAGE),
  );
  const pageStart = currentPage * COMPANIES_PER_PAGE;
  const pageCompanies = filteredCompanies.slice(
    pageStart,
    pageStart + COMPANIES_PER_PAGE,
  );
  const selectedCompany = companies.find(
    (company) => company.slug === selectedSlug,
  );

  function goToPage(page: number) {
    const nextPage = Math.min(Math.max(page, 0), totalPages - 1);
    const nextStart = nextPage * COMPANIES_PER_PAGE;
    const nextPageCompanies = filteredCompanies.slice(
      nextStart,
      nextStart + COMPANIES_PER_PAGE,
    );

    if (
      selectedSlug &&
      !nextPageCompanies.some((company) => company.slug === selectedSlug)
    ) {
      setSelectedSlug(null);
    }
    setCurrentPage(nextPage);
  }

  /**
   * 검색어나 직무가 바뀌면 첫 페이지로 돌아가고, 고른 회사가 거기 없으면
   * 선택을 풉니다.
   */
  function changeFilter(next: Partial<CompanyFilter>) {
    const nextQuery = next.query ?? searchQuery;
    const nextRole = next.role === undefined ? roleFilter : next.role;
    const nextPageCompanies = filterCompanies(companies, {
      query: nextQuery,
      role: nextRole,
    }).slice(0, COMPANIES_PER_PAGE);

    setSearchQuery(nextQuery);
    setRoleFilter(nextRole);
    setCurrentPage(0);
    if (
      selectedSlug &&
      !nextPageCompanies.some((company) => company.slug === selectedSlug)
    ) {
      setSelectedSlug(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* 제목은 두 칸 격자 밖에 둡니다. 안에 두면 오른쪽 패널이 제목 높이에서
          시작해 왼쪽 도구 줄(직무 필터·검색창)보다 한 줄 위로 솟습니다 — 밖에
          두면 패널 위 끝이 도구 줄 위 끝과 맞습니다. 목록 section 은 id 로
          이 제목을 가리키므로(aria-labelledby) 이름은 그대로 붙습니다.

          곳 수는 제목 바로 옆, 같은 글자 바닥선(items-baseline)에 둡니다.
          제목 아래 따로 한 줄을 두면 제목과 도구 줄 사이가 그만큼 벌어집니다. */}
      <div className="flex items-baseline gap-2">
        <h2
          id="company-list-title"
          className="text-h2 font-semibold text-balance"
        >
          회사 선택
        </h2>
        <p className="font-mono text-meta text-ink-muted tabular-nums">
          {filteredCompanies.length}곳
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        <section
          aria-labelledby="company-list-title"
          className="flex min-w-0 flex-col gap-4"
        >
          {/* 직무 필터와 검색창은 한 줄입니다. 둘 다 아래 목록을 좁히는
              조작이라 한 도구 줄로 묶습니다. 필터는 왼쪽, 검색창은 오른쪽
              끝이고(`justify-between`) 검색창 폭은 회사 이름 하나 들어갈
              만큼(`w-64`)만 줍니다 — 남은 폭을 다 주면 목록보다 검색창이 먼저
              눈에 들어옵니다. 폭이 모자라면(사이드 패널이 붙는 lg 구간)
              검색창이 다음 줄 왼쪽으로 내려가고, 좁은 화면에서는 한 줄을 다
              씁니다.

              필터는 회사 카드와 다르게 생겨야 합니다. 둘 다 흰 바탕 테두리
              칸이면 "직무를 고른 것" 과 "회사를 고른 것" 이 같은 종류의 선택으로
              보입니다. 그래서 다섯 칸을 칸막이로 이어 붙인 탭 막대로 둡니다 —
              바탕은 검색창과 같은 파인 색(`bg-sunken`)이라 검색창과 짝을 이루는
              입력 도구로 읽힙니다. 한 줄일 때는 높이를 검색창에 맞춰
              늘립니다(`items-stretch`) — 맞추지 않으면 나란히 선 두 칸의 아래
              선이 3px 어긋납니다.

              고른 칸은 바탕을 칠하지 않고 **테두리 한 줄**만 강조색으로 바꿉니다.
              고른 회사 카드는 테두리에 바탕(`bg-accent-tint`)까지 칠하므로 둘이
              겹쳐 보이지 않습니다. 칸마다 테두리를 두고 `-ml-px` 로 겹쳐서
              칸막이를 만들기 때문에, 고른 칸을 `z-10` 으로 올리면 양옆 칸막이까지
              강조색 한 줄로 덮입니다. hover 는 글자색만 바꿉니다 — 테두리까지
              바꾸면 커서를 올린 칸과 고른 칸이 구분되지 않습니다.

              좁은 화면(sm 미만)에서는 글자와 좌우 여백을 줄여 360px 폭에도
              다섯 칸이 한 줄에 들어가게 하고, 남는 폭은 칸마다 나눠
              가집니다(`grow`). 이어 붙인 막대는 두 줄로 꺾이면 칸막이와 모서리가
              어긋나서 줄바꿈하지 않습니다 — 그래도 넘치면(직무가 늘어나면)
              가로로 밀립니다(`overflow-x-auto`).

              한 번에 하나만 고릅니다. 역매칭(`/match`)도 직무를 하나 고르고
              들어가고, "백엔드와 모바일 둘 중 하나라도" 를 고를 이유는 아직
              없습니다. */}
          <div className="flex flex-wrap items-stretch justify-between gap-3">
            {roles.length > 0 && (
              <div
                role="group"
                aria-label="직무로 좁히기"
                className="flex w-full overflow-x-auto sm:w-auto"
              >
                {[{ id: null, label: "전체" }, ...roles].map((role) => {
                  const isActive = roleFilter === role.id;
                  return (
                    <button
                      key={role.id ?? "all"}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => changeFilter({ role: role.id })}
                      className={cn(
                        "-ml-px inline-flex min-h-11 shrink-0 grow cursor-pointer items-center justify-center border px-1.5 text-caption font-medium whitespace-nowrap transition-colors duration-150 first:ml-0 first:rounded-l-btn last:rounded-r-btn sm:grow-0 sm:px-4 sm:text-body-sm",
                        isActive
                          ? "relative z-10 border-accent bg-surface text-accent"
                          : "border-line-strong bg-sunken text-ink-soft hover:text-ink",
                      )}
                    >
                      {role.label}
                    </button>
                  );
                })}
              </div>
            )}

            <label className="relative block w-full sm:w-64">
              <span className="sr-only">회사명 검색</span>
              <SearchIcon
                size={17}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => changeFilter({ query: event.target.value })}
                placeholder="회사명 검색"
                className="min-h-11 w-full rounded-btn border border-line-strong bg-sunken py-2.5 pr-3.5 pl-10 text-body-sm text-ink outline-none transition-colors duration-150 placeholder:text-ink-muted hover:border-ink-muted focus:border-accent"
              />
            </label>
          </div>

          {/* 목록 최소 높이는 한 쪽(12곳)이 꽉 찼을 때의 높이입니다. 마지막
              쪽처럼 회사가 적어도 아래 쪽 번호 줄이 같은 자리에 남습니다.
              카드 104px(min-h-26) 기준으로 계산합니다 —
                lg: 2칸 × 6줄 = 104 × 6 + 12 × 5 = 684px (42.75rem)
                xl: 3칸 × 4줄 = 104 × 4 + 12 × 3 = 452px (28.25rem)
              카드 높이를 바꾸면 이 두 값도 같이 바꿔야 합니다. */}
          {pageCompanies.length > 0 ? (
            <ul
              className="grid grid-cols-1 content-start gap-3 sm:grid-cols-2 lg:min-h-[42.75rem] xl:min-h-[28.25rem] xl:grid-cols-3"
              aria-label="회사 목록"
            >
              {pageCompanies.map((company) => {
                const isSelected = selectedSlug === company.slug;
                const jobCount = company.jobs?.length ?? 0;

                return (
                  <li key={company.slug} className="flex">
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      aria-controls="selected-company-jobs"
                      onClick={() => setSelectedSlug(company.slug)}
                      className={cardStyle("action", {
                        selected: isSelected,
                        className:
                          "flex min-h-26 w-full cursor-pointer items-center gap-3 p-4 text-left",
                      })}
                    >
                      <CompanyMark
                        name={company.name}
                        logoSrc={company.logoSrc}
                        mark={company.mark}
                      />

                      <span className="min-w-0">
                        {/* 이름은 자르지 않습니다. "카카오엔터프라이즈 /
                            카카오클라우드" 처럼 긴 이름이 말줄임으로 잘리면
                            어느 회사인지 알 수 없습니다. 두 줄이 되면
                            낱말 경계(`break-keep`)에서 끊고, 띄어쓰기 없는
                            긴 이름은 글자 단위로라도 넘깁니다
                            (`wrap-break-word`). 카드 높이(min-h-26)는 이름이
                            두 줄일 때에 맞춰 두어, 한 줄짜리와 두 줄짜리
                            카드가 같은 높이로 섭니다. */}
                        <span className="block text-h3 font-semibold break-keep text-pretty wrap-break-word">
                          {company.name}
                        </span>
                        <span className="mt-0.5 block font-mono text-meta text-ink-muted tabular-nums">
                          {jobCount}개 직무
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div
              className={cardStyle("empty", {
                className:
                  "flex min-h-64 flex-col items-center justify-center p-6 text-center",
              })}
            >
              <h3 className="text-h3 font-semibold text-balance">
                검색 결과가 없어요
              </h3>
              <p className="mt-1.5 text-body-sm text-pretty text-ink-soft">
                {roleFilter
                  ? "다른 이름으로 검색하거나 직무를 바꿔 보세요."
                  : "다른 이름으로 검색해 보세요."}
              </p>
              {/* 검색어만 지웁니다. 필터에 내놓는 직무는 회사가 한 곳 이상
                  있는 것뿐이라(`roleFilterOptions`) 검색어를 지우면 직무를 그대로
                  둬도 목록이 비지 않습니다 — 고른 직무까지 풀면 사용자가 한
                  선택을 하나 더 잃습니다. */}
              <Button
                onClick={() => changeFilter({ query: "" })}
                className="mt-4"
              >
                검색 초기화
              </Button>
            </div>
          )}

          {totalPages > 1 && (
            <nav
              aria-label="회사 목록 페이지"
              className="flex items-center justify-between border-t border-line pt-3"
            >
              <p className="font-mono text-meta text-ink-muted tabular-nums">
                {pageStart + 1}–
                {Math.min(
                  pageStart + COMPANIES_PER_PAGE,
                  filteredCompanies.length,
                )}{" "}
                / {filteredCompanies.length}
              </p>
              {/* 이전·다음 화살표를 조건부로 없애지 않고 늘 자리를 차지하게
                  둡니다. 첫 페이지에서 이전 화살표가 없다가 두 번째 페이지로
                  가는 순간 나타나면, 그 한 칸만큼 숫자 버튼 전체가 오른쪽으로
                  밀립니다 — 페이지를 넘기는 동작인데 화면이 그보다 크게
                  움직여서 지금 어디로 이동했는지 혼란스럽습니다. 경계에서는
                  비활성화만 합니다(Button 컴포넌트의 disabled: 규칙과 같은
                  방식). */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="이전 페이지"
                  disabled={currentPage === 0}
                  onClick={() => goToPage(currentPage - 1)}
                  className="inline-flex size-11 items-center justify-center rounded-btn border border-line-strong bg-surface text-ink transition-colors duration-150 hover:border-accent hover:text-accent disabled:cursor-default disabled:border-line disabled:bg-sunken disabled:text-ink-muted disabled:hover:border-line disabled:hover:text-ink-muted"
                >
                  <ArrowRightIcon size={16} className="rotate-180" />
                </button>

                {Array.from({ length: totalPages }, (_, page) => (
                  <button
                    key={page}
                    type="button"
                    aria-label={`${page + 1}페이지`}
                    aria-current={page === currentPage ? "page" : undefined}
                    onClick={() => goToPage(page)}
                    className={cn(
                      "inline-flex size-11 items-center justify-center rounded-btn border font-mono text-meta tabular-nums transition-colors duration-150",
                      page === currentPage
                        ? "border-accent bg-accent text-accent-on"
                        : "border-line-strong bg-surface text-ink-soft hover:border-accent hover:text-accent",
                    )}
                  >
                    {page + 1}
                  </button>
                ))}

                <button
                  type="button"
                  aria-label="다음 페이지"
                  disabled={currentPage === totalPages - 1}
                  onClick={() => goToPage(currentPage + 1)}
                  className="inline-flex size-11 items-center justify-center rounded-btn border border-line-strong bg-surface text-ink transition-colors duration-150 hover:border-accent hover:text-accent disabled:cursor-default disabled:border-line disabled:bg-sunken disabled:text-ink-muted disabled:hover:border-line disabled:hover:text-ink-muted"
                >
                  <ArrowRightIcon size={16} />
                </button>
              </div>
            </nav>
          )}
        </section>

        <aside
          id="selected-company-jobs"
          aria-labelledby="selected-company-title"
          aria-live="polite"
          className="flex h-full flex-col rounded-card border border-line-strong bg-sunken p-5 lg:p-6"
        >
          {selectedCompany ? (
            <>
              <p className="font-mono text-meta text-accent">$ selected</p>
              <div className="mt-3 flex items-center gap-3 border-b border-line pb-5">
                <CompanyMark
                  name={selectedCompany.name}
                  logoSrc={selectedCompany.logoSrc}
                  mark={selectedCompany.mark}
                  size="md"
                />
                <div className="min-w-0">
                  <h2
                    id="selected-company-title"
                    className="text-h2 font-semibold break-keep text-pretty wrap-break-word"
                  >
                    {selectedCompany.name}
                  </h2>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-h3 font-semibold text-balance">
                  직무 선택
                </h3>
                <p className="mt-1 text-body-sm text-pretty text-ink-soft">
                  {selectedCompany.status === "published"
                    ? "확인할 직무를 골라 주세요."
                    : "근거는 확인됐고 상세 분석을 준비하고 있어요."}
                </p>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {(selectedCompany.jobs ?? []).map((job) =>
                  selectedCompany.status === "published" ? (
                    <ButtonLink
                      key={job.slug}
                      href={routes.companyResult(selectedCompany.slug, job.slug)}
                      className="justify-between"
                    >
                      <span>{job.name}</span>
                      <ArrowRightIcon size={17} className="shrink-0" />
                    </ButtonLink>
                  ) : (
                    <span
                      key={job.slug}
                      aria-disabled="true"
                      className="inline-flex min-h-11 cursor-not-allowed items-center justify-between gap-2 rounded-btn border border-dashed border-line-strong bg-sunken px-5 py-3 text-body-sm leading-none font-medium text-ink-muted"
                    >
                      <span>{job.name}</span>
                      <span className="shrink-0 font-mono text-meta text-ink-muted">
                        준비 중
                      </span>
                    </span>
                  ),
                )}
              </div>
            </>
          ) : (
            <div className="flex grow flex-col items-center justify-center px-2 py-10 text-center">
              <span
                aria-hidden="true"
                className="flex size-12 items-center justify-center rounded-card bg-accent-tint text-accent"
              >
                <BuildingIcon size={24} />
              </span>
              <h2
                id="selected-company-title"
                className="mt-4 text-h3 font-semibold text-balance"
              >
                아직 고른 회사가 없어요
              </h2>
              <p className="mt-1.5 max-w-56 break-keep text-body-sm text-pretty text-ink-soft">
                회사를 고르면 직무를 볼 수 있어요.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
