import { describe, expect, it } from "vitest";
import type { Company, RoleDefinition } from "@/types/data";
import { filterCompanies, roleFilterOptions } from "./company-filter";

function company(name: string, jobs: string[]): Company {
  return {
    slug: name,
    name,
    status: "published",
    jobs: jobs.map((slug) => ({ slug, name: slug })),
  };
}

function role(
  id: string,
  status: RoleDefinition["status"] = "published",
): RoleDefinition {
  return { id, label: `${id} 라벨`, status, tracks: [] };
}

const companies = [
  company("카카오", ["backend", "data-ai"]),
  company("카카오엔터프라이즈", ["backend"]),
  company("업스테이지", ["data-ai"]),
  company("여기어때", ["backend", "frontend", "mobile"]),
  { slug: "준비중", name: "준비중", status: "collecting" } satisfies Company,
];

const names = (list: Company[]) => list.map((c) => c.name);

describe("filterCompanies", () => {
  it("조건이 없으면 전부 남긴다", () => {
    expect(filterCompanies(companies, { query: "", role: null })).toEqual(
      companies,
    );
  });

  it("직무를 고르면 그 직무를 내건 회사만 남긴다", () => {
    expect(
      names(filterCompanies(companies, { query: "", role: "mobile" })),
    ).toEqual(["여기어때"]);
    expect(
      names(filterCompanies(companies, { query: "", role: "data-ai" })),
    ).toEqual(["카카오", "업스테이지"]);
  });

  it("직무 목록이 없는 회사는 직무를 고르면 빠진다", () => {
    expect(
      names(filterCompanies(companies, { query: "", role: "backend" })),
    ).not.toContain("준비중");
  });

  it("검색어와 직무를 함께 걸면 둘 다 맞는 회사만 남긴다", () => {
    expect(
      names(filterCompanies(companies, { query: "카카오", role: "data-ai" })),
    ).toEqual(["카카오"]);
    expect(
      filterCompanies(companies, { query: "업스테이지", role: "backend" }),
    ).toEqual([]);
  });

  it("검색어는 앞뒤 공백과 대소문자를 가리지 않는다", () => {
    const list = [company("NHN Cloud", ["backend"])];
    expect(
      names(filterCompanies(list, { query: "  nhn ", role: null })),
    ).toEqual(["NHN Cloud"]);
  });
});

describe("roleFilterOptions", () => {
  it("카탈로그 순서를 따르고, 내건 회사가 없는 직무는 뺀다", () => {
    const roles = [
      role("backend"),
      role("frontend"),
      role("data-ai"),
      role("mobile"),
      role("embedded"),
    ];
    expect(roleFilterOptions(roles, companies).map((r) => r.id)).toEqual([
      "backend",
      "frontend",
      "data-ai",
      "mobile",
    ]);
  });

  it("폐기된 직무는 회사가 있어도 뺀다", () => {
    expect(
      roleFilterOptions([role("backend", "deprecated")], companies),
    ).toEqual([]);
  });

  it("이름은 카탈로그의 label 을 쓴다", () => {
    expect(roleFilterOptions([role("backend")], companies)).toEqual([
      { id: "backend", label: "backend 라벨" },
    ]);
  });
});
