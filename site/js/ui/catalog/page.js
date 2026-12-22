// The catalog shows the models page by page: «Показати ще».

export const PAGE = 60;
let shownCount = PAGE;

export const shownModels = () => shownCount;

export function showMoreModels() {
  shownCount += PAGE;
}

export function showFirstPage() {
  shownCount = PAGE;
}
