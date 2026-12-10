const WIDTH = 760;

function currentDark(): boolean {
  const theme = document.documentElement.dataset.theme;
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return matchMedia("(prefers-color-scheme: dark)").matches;
}

function syncThemeButton(): void {
  const button = document.querySelector<HTMLElement>("[data-theme-toggle]");
  if (button) button.setAttribute("aria-pressed", currentDark() ? "true" : "false");
}

function syncLayoutButtons(): void {
  const compare = document.querySelector<HTMLElement>(".compare");
  const layout = compare?.dataset.layout ?? "fit";
  document.querySelectorAll<HTMLElement>("[data-compare-layout]").forEach((button) => {
    button.setAttribute("aria-pressed", button.dataset.compareLayout === layout ? "true" : "false");
  });
}

let pending = 0;
function rescale(): void {
  const stages = document.querySelectorAll<HTMLElement>(".compare__stage");
  stages.forEach((stage) => {
    const frame = stage.querySelector<HTMLElement>(".compare__frame");
    if (!frame) return;
    const scale = Math.min(1, stage.clientWidth / WIDTH);
    const transform = scale < 1 ? `scale(${scale})` : "";
    if (frame.style.transform !== transform) frame.style.transform = transform;
    const height = Math.max(120, Math.ceil(frame.scrollHeight * scale));
    if (stage.dataset.height !== String(height)) {
      stage.dataset.height = String(height);
      stage.style.height = `${height}px`;
    }
  });
}

function schedule(): void {
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    rescale();
  });
}

function observe(): void {
  const compare = document.querySelector(".compare");
  if (!compare) return;
  const resize = new ResizeObserver(schedule);
  const mutation = new MutationObserver(schedule);
  document.querySelectorAll<HTMLElement>(".compare__stage").forEach((stage) => {
    resize.observe(stage);
    const frame = stage.querySelector<HTMLElement>(".compare__frame");
    if (frame) resize.observe(frame);
  });
  mutation.observe(compare, { subtree: true, childList: true, attributes: true });
  window.addEventListener("resize", schedule);
  schedule();
}

document.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const layoutButton = target.closest<HTMLElement>("[data-compare-layout]");
  if (layoutButton) {
    const compare = document.querySelector<HTMLElement>(".compare");
    if (compare) compare.dataset.layout = layoutButton.dataset.compareLayout ?? "fit";
    syncLayoutButtons();
    schedule();
    return;
  }

  if (target.closest("[data-compare-reset]")) {
    location.reload();
    return;
  }

  const themeButton = target.closest("[data-theme-toggle]");
  if (themeButton) {
    const next = currentDark() ? "light" : "dark";
    const root = document.documentElement;
    root.dataset.theme = next;
    root.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("theme", next);
    } catch {
      // The switch still applies to this page.
    }
    syncThemeButton();
    return;
  }

  const localeLink = target.closest<HTMLElement>("[data-locale]");
  if (localeLink?.dataset.locale) {
    try {
      localStorage.setItem("locale", localeLink.dataset.locale);
    } catch {
      // The target URL already carries the language.
    }
  }
});

document.addEventListener("change", (event) => {
  const target = event.target;
  if (target instanceof HTMLSelectElement && target.matches("[data-compare-picker]")) {
    location.assign(target.value);
  }
});

syncThemeButton();
syncLayoutButtons();
observe();

export const compareReady = true;
