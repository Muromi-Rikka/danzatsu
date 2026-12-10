import { render as testingLibraryRender } from "@testing-library/vue";

/**
 * `render` with free-form props. Vue components take undeclared DOM attributes
 * as fallthrough attrs, which the testing library's prop types reject even
 * though the runtime accepts them, so the attributes go through here.
 */
export function render(
  component: unknown,
  options?: {
    props?: Record<string, unknown>;
    attrs?: Record<string, unknown>;
    slots?: Record<string, (scope?: any) => unknown>;
    container?: Element;
  },
) {
  const { attrs, ...rest } = options ?? {};
  return testingLibraryRender(
    component as never,
    { ...rest, props: { ...rest.props, ...attrs } } as never,
  );
}
