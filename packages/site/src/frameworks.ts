export const FRAMEWORKS = ["react", "solid", "angular", "vue"] as const;
export type Framework = (typeof FRAMEWORKS)[number];
export const FRAMEWORK_LABELS = {
  react: "React",
  solid: "Solid",
  angular: "Angular",
  vue: "Vue",
} as const;
