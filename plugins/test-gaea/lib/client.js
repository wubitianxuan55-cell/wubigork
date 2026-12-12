// test-gaea — minimal control plugin: hand-written source, no build step,
// same shape as dsh-logo-swap. Probes whether the loader materializes and
// applies a third-party client bundle on this base at all.
window.__ModuleLoader__.load({
  id: "test-gaea",
  factory: (require) => {
    const React = require("react");
    const { createElement: h } = React;
    return {
      inject: ["slots"],
      apply(ctx) {
        window.__TEST_GAEA_APPLIED__ = true;
        ctx.slots.inject("sidebar.panellist", () =>
          ctx.slots.register(
            { name: "sidebar.panellist", id: "test-gaea", order: 60, label: "Test Gaea" },
            (props) => h("span", { style: { fontSize: 10 } }, "T"),
          ),
        );
        window.__TEST_GAEA_INJECTED__ = "ok";
      },
    };
  },
});
