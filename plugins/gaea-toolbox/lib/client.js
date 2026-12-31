window.__ModuleLoader__.load({ id: 'gaea-toolbox', factory: (require) => {
  (window).__GAEA_TOOLBOX__ = ((window).__GAEA_TOOLBOX__ || 0) + 1;
  var module = { exports: {} };
  var exports = module.exports;
  try {
  (function (require, module, exports) {
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// client/index.tsx
var index_exports = {};
__export(index_exports, {
  ToolboxPanel: () => ToolboxPanel,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");

// client/native-copy.zh.ts
var NATIVE_TOOL_DESCRIPTION_ZH = {
  apply_patch: "\u7528\u4E00\u4E2A\u8865\u4E01\u521B\u5EFA\u3001\u66F4\u65B0\u3001\u5220\u9664\u6216\u79FB\u52A8 UTF-8 \u6587\u672C\u6587\u4EF6\uFF1B\u4F18\u5148\u7528\u4E8E\u8DE8\u591A\u4E2A\u6587\u4EF6\u6216\u76F8\u9694\u533A\u57DF\u7684\u4FEE\u6539\u3002",
  ask_user_question: "\u9700\u8981\u786E\u8BA4\u3001\u9009\u62E9\u6216\u8865\u5145\u4FE1\u606F\u65F6\uFF0C\u5411\u7528\u6237\u63D0\u51FA\u4E00\u4E2A\u7B80\u77ED\u95EE\u9898\u3002\u8FD4\u56DE\u7A7A\u9009\u9879\u4E14\u6CA1\u6709\u81EA\u5B9A\u4E49\u56DE\u7B54\uFF0C\u8868\u793A\u7528\u6237\u8DF3\u8FC7\u4E86\u8BE5\u95EE\u9898\u3002",
  cordis_inspect: "\u7F16\u5199\u6216\u914D\u7F6E\u63D2\u4EF6\u524D\u68C0\u67E5\u8FD0\u884C\u65F6 API\u3002\u7701\u7565 query \u53EF\u67E5\u770B\u63D0\u4F9B\u65B9\u3001\u65B9\u6CD5\u4E0E\u8F93\u5165\u7ED3\u6784\uFF1B\u4F20\u5165\u7CBE\u786E\u6761\u76EE\u540D\u53EF\u8BFB\u53D6\u8BE6\u60C5\u3002\u53EA\u8BFB\uFF0C\u4E0D\u80FD\u8C03\u7528\u4E1A\u52A1\u65B9\u6CD5\u3002",
  create_goal: "\u521B\u5EFA\u53EF\u6301\u4E45\u5316\u7684\u76EE\u6807\uFF0C\u8BA9\u672C\u4F1A\u8BDD\u5728\u540E\u7EED\u81EA\u52A8\u7EED\u8DD1\u8F6E\u6B21\u4E2D\u6301\u7EED\u63A8\u8FDB\u3002\u9002\u7528\u4E8E\u957F\u4EFB\u52A1\uFF0C\u5373\u4F7F\u6CA1\u6709\u76F4\u63A5\u8BF4\u201C\u76EE\u6807\u201D\uFF1B\u4E0D\u8981\u7528\u4E8E\u666E\u901A\u5355\u6B65\u8BF7\u6C42\u3002",
  edit: "\u901A\u8FC7\u628A\u6307\u5B9A\u539F\u6587\u66FF\u6362\u4E3A\u65B0\u6587\u672C\uFF0C\u7F16\u8F91\u73B0\u6709 UTF-8 \u6587\u672C\u6587\u4EF6\u3002",
  get_goal: "\u8BFB\u53D6\u5F53\u524D\u4F1A\u8BDD\u76EE\u6807\uFF0C\u5305\u62EC update_goal \u6240\u9700\u7684\u6807\u8BC6\u4E0E\u4FEE\u8BA2\u53F7\u3002",
  glob: "\u6309 glob \u6A21\u5F0F\u67E5\u627E\u6587\u4EF6\uFF08\u4E0D\u67E5\u627E\u76EE\u5F55\uFF09\uFF0C\u5305\u62EC\u9690\u85CF\u6587\u4EF6\u548C\u88AB\u5FFD\u7565\u6587\u4EF6\u3002\u6309\u4FEE\u6539\u65F6\u95F4\u987A\u5E8F\u6700\u591A\u8FD4\u56DE 100 \u4E2A\u8DEF\u5F84\uFF1B\u66F4\u591A\u65F6\u53EA\u4FDD\u7559\u524D 100 \u4E2A\u5E76\u62A5\u544A\u622A\u65AD\u3002",
  grep: "\u4F7F\u7528 ripgrep \u6B63\u5219\u641C\u7D22\u6587\u4EF6\u5185\u5BB9\uFF0C\u8FD4\u56DE\u5E26\u884C\u53F7\u7684\u7ED3\u679C\u5E76\u6309\u6587\u4EF6\u5206\u7EC4\u3002\u6700\u591A\u8FD4\u56DE 250 \u6761\u5339\u914D\uFF1B\u66F4\u591A\u65F6\u8BF4\u660E\u5DF2\u622A\u65AD\u5E76\u62A5\u544A\u5B8C\u6574\u6570\u91CF\u3002",
  image_gen: "\u7528\u6A21\u578B\u4E2D\u5FC3\u300C\u751F\u56FE\u80FD\u529B\u300D\u7ED1\u5B9A\u7684\u5F15\u64CE\u751F\u6210\u5C01\u9762\u3001\u573A\u666F\u63D2\u56FE\u548C\u89D2\u8272\u7ACB\u7ED8\uFF0C\u4E0E\u7ED8\u68A6\u9762\u677F\u5171\u7528\u751F\u6210\u94FE\u3002\u6587\u4EF6\u4FDD\u5B58\u5230\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u7684 .gaea/uploads/\uFF0C\u56DE\u6267\u5217\u51FA\u50CF\u7D20\u5C3A\u5BF8\uFF1B\u4E0D\u9002\u5408\u751F\u6210\u5FC5\u987B\u5E26\u6587\u5B57\u7684\u56FE\u8868\u6216\u5E03\u5C40\u3002\u5F15\u64CE\u672A\u914D\u7F6E\u6216\u672A\u8FD0\u884C\u65F6\u5982\u5B9E\u62A5\u544A\u3002",
  job_kill: "\u8BF7\u6C42\u53D6\u6D88\u6B63\u5728\u8FD0\u884C\u7684\u540E\u53F0\u4F5C\u4E1A\u3002",
  job_list: "\u5217\u51FA\u540E\u53F0\u4F5C\u4E1A\uFF08\u8FD0\u884C\u4E2D\u4E0E\u5DF2\u7ED3\u675F\uFF09\uFF0C\u5305\u542B\u6807\u8BC6\u3001\u7C7B\u578B\u548C\u72B6\u6001\u3002",
  job_output: "\u8BFB\u53D6\u540E\u53F0\u4F5C\u4E1A\u8F93\u51FA\uFF1A\u6D41\u5F0F\u4F5C\u4E1A\u8FD4\u56DE\u81EA\u4E0A\u6B21\u8BFB\u53D6\u540E\u7684\u65B0\u589E\u5185\u5BB9\uFF1B\u6700\u7EC8\u8F93\u51FA\u4F5C\u4E1A\u8FD4\u56DE\u5DF2\u7ED3\u675F\u4EFB\u52A1\u7684\u7ED3\u679C\u3002",
  list_agents: "\u5217\u51FA\u5B8C\u6574\u5B50\u4EE3\u7406\u6811\uFF1A\u6839\u4EE3\u7406\u3001\u6240\u6709\u53EF\u8FBE\u4E14\u53EF\u7EE7\u7EED\u7684\u540E\u4EE3\uFF0C\u4EE5\u53CA\u5F53\u524D\u4EE3\u7406\u3002\u5171\u4EAB\u5BB9\u91CF\u4F1A\u663E\u793A\u8FD0\u884C\u4E2D\u6570\u91CF\u4E0E\u4E0A\u9650\uFF1B\u5BB9\u91CF\u4E0D\u8DB3\u65F6\u4E0D\u8981\u7EE7\u7EED\u521B\u5EFA\u4EE3\u7406\u3002",
  list_mcp_resource_templates: "\u5217\u51FA\u6307\u5B9A MCP \u670D\u52A1\u5668\u63D0\u4F9B\u7684\u5E26\u53C2\u6570\u8D44\u6E90 URI \u6A21\u677F\u3002",
  list_mcp_resources: "\u5217\u51FA\u6307\u5B9A MCP \u670D\u52A1\u5668\u63D0\u4F9B\u7684\u53EF\u7528\u8D44\u6E90\u3002",
  list_subagent_models: "\u67E5\u770B\u53EF\u663E\u5F0F\u9009\u62E9\u5B50\u4EE3\u7406\u6A21\u578B\u7684\u7EBF\u8DEF\u3002\u65E0\u53C2\u6570\u65F6\u5217\u51FA\u5DF2\u6388\u6743\u63D0\u4F9B\u65B9\uFF1B\u4F20\u5165 provider \u67E5\u770B\u8BE5\u63D0\u4F9B\u65B9\u7684\u6A21\u578B\uFF1B\u518D\u4F20 model \u67E5\u770B\u8BE5\u6A21\u578B\u7684\u63A8\u7406\u6863\u4F4D\u7B49\u80FD\u529B\u3002",
  plugin_manager: "\u5217\u51FA\u5F53\u524D\u914D\u7F6E\u4E2D\u7684\u63D2\u4EF6\u6216\u63D2\u4EF6\u5305\uFF0C\u4E5F\u53EF\u542F\u7528\u3001\u505C\u7528\u3001\u5B89\u88C5\u6216\u79FB\u9664\u63D2\u4EF6\u5305\u3002\u6BCF\u6B21\u64CD\u4F5C\u90FD\u9700\u8981\u5B8C\u5168\u8BBF\u95EE\u6743\u9650\u6216\u5BA1\u6279\u3002",
  present: "\u5C06\u73B0\u6709\u6587\u4EF6\u58F0\u660E\u4E3A\u4EA4\u4ED8\u7ED9\u7528\u6237\u7684\u6700\u7EC8\u4EA7\u7269\u3002\u5BBF\u4E3B\u53EF\u80FD\u5728\u56DE\u5408\u7ED3\u675F\u540E\u624D\u5C55\u793A\uFF0C\u56E0\u6B64\u8BF7\u5728\u6587\u4EF6\u5B9A\u7A3F\u540E\u8C03\u7528\u4E00\u6B21\uFF1B\u5982\u679C\u7528\u6237\u9700\u8981\u63D0\u524D\u5BA1\u9605\uFF0C\u5E94\u76F4\u63A5\u5728\u6D88\u606F\u91CC\u7ED9\u51FA\u6587\u4EF6\u94FE\u63A5\u3002\u9002\u5408\u7528\u6237\u9700\u8981\u5355\u72EC\u6587\u4EF6\uFF08\u5C24\u5176\u662F Office \u6587\u6863\u3001\u8868\u683C\u548C\u5E7B\u706F\u7247\uFF09\u7684\u573A\u666F\uFF0C\u666E\u901A\u56DE\u7B54\u5DF2\u8DB3\u591F\u65F6\u4F18\u5148\u7528\u6700\u7EC8\u56DE\u590D\u3002\u5C55\u793A\u4E0D\u4F1A\u590D\u5236\u6587\u4EF6\u5185\u5BB9\u3002",
  pwsh: "\u6267\u884C PowerShell \u547D\u4EE4\uFF08`pwsh -Command`\uFF09\u5E76\u8FD4\u56DE\u6807\u51C6\u8F93\u51FA\u4E0E\u6807\u51C6\u9519\u8BEF\u3002\u6BCF\u6B21\u8C03\u7528\u4F7F\u7528\u65B0\u7684 pwsh \u8FDB\u7A0B\uFF1B\u5207\u6362\u76EE\u5F55\u8BF7\u4F20\u5165 `workdir`\uFF0C\u4E0D\u8981\u4F7F\u7528 `cd`\u3002\u8DEF\u5F84\u91C7\u7528 Windows \u539F\u751F\u683C\u5F0F\uFF0C\u73AF\u5883\u53D8\u91CF\u7528 `$env:NAME` \u8BFB\u53D6\u3002\u957F\u8F93\u51FA\u53EA\u4FDD\u7559\u672B\u5C3E\uFF0C\u5E76\u62A5\u544A\u5B8C\u6574\u8F93\u51FA\u4FDD\u5B58\u8DEF\u5F84\uFF1B\u5220\u9664\u6216\u79FB\u52A8\u524D\u5FC5\u987B\u786E\u8BA4\u89E3\u6790\u540E\u7684\u7EDD\u5BF9\u8DEF\u5F84\u3002",
  read: "\u8BFB\u53D6 UTF-8 \u6587\u672C\u6587\u4EF6\uFF0C\u8FD4\u56DE\u5E26\u884C\u53F7\u7684\u5185\u5BB9\u3002",
  read_image: "\u8BFB\u53D6 PNG\u3001JPEG\u3001WebP \u6216 GIF \u56FE\u7247\u5E76\u8FD4\u56DE\u56FE\u50CF\u672C\u8EAB\u3002\u5927\u56FE\u4F1A\u81EA\u52A8\u7F29\u5C0F\uFF1B\u4E0D\u8981\u5B89\u88C5\u56FE\u50CF\u5E93\u6216\u81EA\u884C\u751F\u6210\u7F29\u7565\u56FE\u3002",
  read_mcp_resource: "\u6309 URI \u4ECE\u6307\u5B9A MCP \u670D\u52A1\u5668\u8BFB\u53D6\u8D44\u6E90\u3002\u53EF\u4F7F\u7528\u5DF2\u5217\u51FA\u7684\u8D44\u6E90\u6216\u5DF2\u5C55\u5F00\u7684\u8D44\u6E90\u6A21\u677F\u3002",
  render_ui: "\u5728\u5BF9\u8BDD\u5DE5\u5177\u884C\u4E2D\u6E32\u67D3\u4EA4\u4E92\u5F0F UI \u5361\u7247\uFF1A\u4F20\u5165 GenUI \u89C4\u8303\uFF08\u767D\u540D\u5355\u7EC4\u4EF6\u6811\uFF0C\u53C2\u89C1 genui \u6280\u80FD\u6216\u7CFB\u7EDF\u63D0\u793A\u8BCD\u53C2\u8003\uFF09\u3002\u9002\u5408\u72EC\u7ACB\u754C\u9762\uFF1B\u6781\u7B80\u7684\u7EAF\u6587\u672C\u7ED3\u679C\u4E0D\u5FC5\u4F7F\u7528\u3002",
  run_code: "\u8FD0\u884C\u4E00\u6BB5\u53EF\u8C03\u7528\u73B0\u6709\u5DE5\u5177\u7684 TypeScript \u7A0B\u5E8F\u3002\u5FC5\u987B\u63D0\u4F9B `code`\uFF08\u8981\u8FD0\u884C\u7684\u7A0B\u5E8F\uFF09\u548C `description`\uFF08\u7528\u9014\u6458\u8981\uFF09\u3002\u7A0B\u5E8F\u91CC\u901A\u8FC7 `await` \u8C03\u7528\u5DE5\u5177\uFF0C\u9002\u5408\u9700\u8981\u6279\u91CF\u5904\u7406\u6216\u7528\u4EE3\u7801\u7EC4\u7EC7\u5DE5\u5177\u8C03\u7528\u7684\u4EFB\u52A1\u3002",
  schedule_create: "\u521B\u5EFA\u5B9A\u65F6\u4EFB\u52A1\u3002\u6BCF\u6B21\u89E6\u53D1\u65F6\uFF0C\u63D0\u793A\u8BCD\u90FD\u4F1A\u4F5C\u4E3A\u8BA1\u5212\u6D88\u606F\u4ECE\u7528\u6237\u53D1\u9001\u5230\u76EE\u6807\u4F1A\u8BDD\u3002\u7ED3\u679C\u5305\u542B\u4EFB\u52A1\u6807\u8BC6\u3001\u4E0B\u6B21\u8FD0\u884C\u65F6\u95F4\u4E0E\u8C03\u5EA6\u5B89\u6392\u3002",
  schedule_edit: "\u66F4\u65B0\u3001\u6682\u505C\u3001\u6062\u590D\u6216\u5220\u9664\u4E00\u4E2A\u5B9A\u65F6\u4EFB\u52A1\u3002\u5220\u9664\u540E\u4E0D\u4F1A\u64A4\u56DE\u5DF2\u7ECF\u6392\u961F\u7684\u6D88\u606F\u3002",
  schedule_list: "\u5217\u51FA\u5B9A\u65F6\u4EFB\u52A1\uFF0C\u5305\u62EC\u5176\u4ED6\u4F1A\u8BDD\u521B\u5EFA\u7684\u4EFB\u52A1\u3002\u6D3B\u52A8\u4EFB\u52A1\u6392\u5728\u524D\u9762\uFF0C\u5E76\u6309\u8BA1\u5212\u65F6\u95F4\u6392\u5E8F\u3002",
  schedule_view: "\u67E5\u770B\u4E00\u4E2A\u5B9A\u65F6\u4EFB\u52A1\u7684\u8BE6\u60C5\u3002",
  send_message: "\u5411\u67D0\u4E2A\u4EE3\u7406\u53D1\u9001\u6D88\u606F\u3002\u5DE5\u4F5C\u4E2D\u7684\u4EE3\u7406\u4F1A\u5728\u4E0B\u4E00\u4E2A\u6B65\u9AA4\u6536\u5230\uFF0C\u7A7A\u95F2\u4EE3\u7406\u4F1A\u5F00\u542F\u65B0\u4E00\u8F6E\u3002\u8FD4\u56DE\u6295\u9012\u786E\u8BA4\u3002",
  sidebar_open: "\u5728\u53D1\u8D77\u8C03\u7528\u7684\u4F1A\u8BDD\u4FA7\u680F\u4E2D\u6253\u5F00\u672C\u5730\u6587\u4EF6\u3001\u672C\u5730\u6587\u4EF6\u5939\u6216 HTTP(S) \u9875\u9762\u3002\u6253\u5F00\u6587\u4EF6\u4F1A\u8FDB\u5165\u4FA7\u680F\u7F16\u8F91\u5668\uFF0C\u540C\u4E00\u8DEF\u5F84\u5DF2\u6253\u5F00\u65F6\u76F4\u63A5\u805A\u7126\uFF1B\u6253\u5F00\u6587\u4EF6\u5939\u4F1A\u8FDB\u5165\u4FA7\u680F\u6587\u4EF6\u89C6\u56FE\u3002",
  skill: "\u52A0\u8F7D\u67D0\u9879\u6280\u80FD\u7684\u5B8C\u6574\u8BF4\u660E\u3002\u5F53\u4EFB\u52A1\u70B9\u540D\u6216\u660E\u663E\u5339\u914D\u4F1A\u8BDD\u6280\u80FD\u76EE\u5F55\u4E2D\u7684\u6280\u80FD\u65F6\uFF0C\u6267\u884C\u524D\u5148\u8C03\u7528\u3002",
  subagent: "\u628A\u4E00\u4E2A\u81EA\u5305\u542B\u4EFB\u52A1\u4EA4\u7ED9\u62E5\u6709\u72EC\u7ACB\u4E0A\u4E0B\u6587\u7684\u5B50\u4EE3\u7406\uFF0C\u7528\u4E8E\u5378\u8F7D\u9700\u8981\u4E13\u6CE8\u5904\u7406\u7684\u7814\u7A76\u3001\u9650\u5B9A\u8303\u56F4\u5185\u7684\u5B9E\u73B0\u6216\u5206\u6790\u3002\u4E0D\u8981\u7528\u5B83\u5904\u7406\u53EF\u4EE5\u76F4\u63A5\u5B8C\u6210\u7684\u5C0F\u4EFB\u52A1\uFF0C\u4E5F\u4E0D\u8981\u628A\u9700\u8981\u5EF6\u7EED\u5F53\u524D\u5BF9\u8BDD\u4E0A\u4E0B\u6587\u7684\u4EFB\u52A1\u4EA4\u7ED9\u666E\u901A\u5B50\u4EE3\u7406\u3002",
  subagent_fork: "\u628A\u4EFB\u52A1\u4EA4\u7ED9\u7EE7\u627F\u5F53\u524D\u5BF9\u8BDD\u7684\u5B50\u4EE3\u7406\uFF1A\u5B83\u5E26\u6709\u6B64\u524D\u6240\u6709\u5DF2\u5B8C\u6210\u8F6E\u6B21\u4F5C\u4E3A\u4E0A\u4E0B\u6587\uFF0C\u4F46\u770B\u4E0D\u5230\u6B63\u5728\u8FDB\u884C\u7684\u8FD9\u4E00\u8F6E\u3002\u9002\u5408\u9700\u8981\u57FA\u4E8E\u73B0\u6709\u8BA8\u8BBA\u548C\u51B3\u5B9A\u7EE7\u7EED\u63A8\u8FDB\u7684\u5B50\u4EFB\u52A1\u3002",
  todo_write: "\u8BB0\u5F55\u5E76\u66F4\u65B0\u4EFB\u52A1\u6E05\u5355\uFF0C\u7528\u6765\u89C4\u5212\u591A\u6B65\u5DE5\u4F5C\u5E76\u5C55\u793A\u8FDB\u5EA6\uFF1B\u7B80\u5355\u5355\u6B65\u4EFB\u52A1\u53EF\u4EE5\u8DF3\u8FC7\u3002\u5F00\u59CB\u524D\u4E3A\u6BCF\u4E2A\u5177\u4F53\u6B65\u9AA4\u5EFA\u7ACB\u4E00\u9879\uFF0C\u5DE5\u4F5C\u671F\u95F4\u4FDD\u6301\u5F53\u524D\u9879\u4E3A `in_progress`\uFF0C\u5B8C\u6210\u540E\u7ACB\u5373\u6807\u8BB0\u4E3A `completed`\u3002",
  update_goal: "\u66F4\u65B0\u5F53\u524D\u76EE\u6807\u3002",
  validate_dsh_ui: "\u5728\u8F93\u51FA ```dsh-ui \u56F4\u680F\u524D\u6821\u9A8C\u5176\u4E2D\u7684 JSON \u6B63\u6587\u3002\u975E\u5E73\u51E1\u89C4\u683C\uFF08\u81F3\u5C11 3 \u4E2A\u8282\u70B9\u6216\u5305\u542B\u8868\u683C\uFF09\u5E94\u5148\u6821\u9A8C\uFF1B\u6781\u7B80\u89C4\u683C\uFF08\u6700\u591A 2 \u4E2A\u8282\u70B9\uFF09\u53EF\u4EE5\u8DF3\u8FC7\u3002\u4F20\u5165\u5373\u5C06\u8F93\u51FA\u7684\u7CBE\u786E JSON \u6587\u672C\u3002",
  wait_agent: "\u7B49\u5230\u4E0B\u4E00\u6B65\u51FA\u73B0\u65B0\u8F93\u5165\uFF0C\u5305\u62EC\u4EE3\u7406\u6D88\u606F\u3001\u5B8C\u6210\u901A\u77E5\u6216\u7528\u6237\u63D2\u8BDD\u3002\u5DF2\u6709\u5F85\u5904\u7406\u8F93\u5165\u65F6\u4F1A\u7ACB\u5373\u8FD4\u56DE\uFF1B`timedOut: false` \u8868\u793A\u4ECD\u6709\u8F93\u5165\u7B49\u5F85\u5904\u7406\u3002\u7B49\u5F85\u671F\u95F4\u4E0D\u8981\u5FD9\u8F6E\u8BE2\u3002",
  workflow: "\u8FD0\u884C JavaScript \u5DE5\u4F5C\u6D41\u811A\u672C\uFF0C\u89C4\u6A21\u5316\u7F16\u6392\u5B50\u4EE3\u7406\u3002\u9002\u5408\u591A\u6587\u4EF6\u5BA1\u8BA1\u3001\u8FC1\u79FB\u3001\u591A\u89D2\u5EA6\u8C03\u7814\u3001\u5BF9\u6297\u6027\u9A8C\u8BC1\u7B49\u53EF\u5E76\u884C\u5C55\u5F00\u7684\u5DE5\u4F5C\uFF1A\u628A\u7F16\u6392\u5199\u6210\u811A\u672C\uFF0C\u800C\u4E0D\u662F\u9010\u8F6E\u59D4\u6D3E\u3002\u811A\u672C\u53EA\u80FD\u901A\u8FC7\u4EE3\u7406\u94A9\u5B50\u63A8\u8FDB\u5DE5\u4F5C\uFF0C\u4E0D\u76F4\u63A5\u4F7F\u7528\u6587\u4EF6\u7CFB\u7EDF\u3001\u7F51\u7EDC\u3001\u5B9A\u65F6\u5668\u6216 Node.js API\u3002",
  write: "\u521B\u5EFA\u6216\u5B8C\u6574\u66FF\u6362 UTF-8 \u6587\u672C\u6587\u4EF6\u3002"
};
function nativeToolDescriptionZh(name, original) {
  return NATIVE_TOOL_DESCRIPTION_ZH[name] || original;
}

// client/skill-copy.zh.ts
var SKILL_DESCRIPTION_ZH = {
  "diagnose-windows-sandbox-acl": "Windows \u4E0A\u9047\u5230\u610F\u5916\u7684 DSH \u6C99\u7BB1\u8BBF\u95EE\u62D2\u7EDD\u65F6\u4F7F\u7528\uFF1A\u4F8B\u5982\u5DE5\u4F5C\u533A\u5199\u5165\u6216\u5217\u76EE\u5F55\u5931\u8D25\uFF0C\u6216\u539F\u672C\u53EF\u8BFB\u7684\u8DEF\u5F84\u65E0\u6CD5\u8BFB\u53D6\u3002\u5185\u7F6E\u547D\u4EE4\u4F1A\u68C0\u67E5\u76EE\u6807\u8DEF\u5F84\u4E0E\u6BCF\u4E00\u7EA7\u7956\u5148\u76EE\u5F55\uFF0C\u5E76\u5728\u540C\u4E00\u6B21\u8FD0\u884C\u4E2D\u4FEE\u590D\u5DF2\u786E\u8BA4\u7684\u6587\u4EF6\u6743\u9650\u95EE\u9898\uFF1B\u6B63\u5E38\u7684\u6C99\u7BB1\u9694\u79BB\u62D2\u7EDD\u4E0D\u9700\u8981\u4FEE\u590D\u6743\u9650\u3002",
  "dsh-doc": "\u9700\u8981\u4E86\u89E3\u6B63\u5728\u8FD0\u884C\u7684 DeepSeek Harness\uFF08DSH\uFF09\u672C\u8EAB\u65F6\u4F7F\u7528\uFF1A\u529F\u80FD\u3001\u8BBE\u7F6E\u3001\u63D2\u4EF6\u3001Agent \u9884\u8BBE\u3001\u5DE5\u5177\u6216 Cordis API \u5982\u4F55\u5DE5\u4F5C\uFF1B\u8BBE\u8BA1\u3001\u5BA1\u67E5\u3001\u6784\u5EFA\u3001\u5B89\u88C5\u3001\u542F\u7528\u6216\u8C03\u8BD5 DSH \u63D2\u4EF6\u3001\u63D2\u4EF6\u5305\u3001MCP \u8FDE\u63A5\u3001Agent \u9884\u8BBE\u3001\u63D2\u4EF6\u56FE\u6807\u6216\u8BE6\u60C5\u9875\u3001\u5DE5\u5177\u5B9A\u4E49\u4E0E\u6280\u80FD\uFF1B\u4EE5\u53CA\u628A\u63D2\u4EF6\u6216 profile \u5347\u7EA7\u5230\u65B0\u7248 DSH \u65F6\u3002\u52A0\u8F7D\u672C\u6280\u80FD\u672C\u8EAB\u4E0D\u4F1A\u6388\u4E88\u4FEE\u6539\u6587\u4EF6\u6216 profile \u7684\u6743\u9650\u3002",
  "dsh-market-install-card": "\u5728\u56DE\u7B54\u4E0B\u65B9\u63A8\u8350 dsh-market \u4E2D\u7684\u793E\u533A\u63D2\u4EF6\u65F6\uFF0C\u63D0\u4F9B\u4E00\u4E2A\u53EF\u70B9\u51FB\u7684\u793E\u533A\u63D2\u4EF6\u5B89\u88C5\u5361\u7247\u3002",
  "dsh-upgrade-plugin": "\u5DF2\u5B89\u88C5\u7684 DSH \u63D2\u4EF6\u5728\u5347\u7EA7\u540E\u505C\u6B62\u52A0\u8F7D\u65F6\u4F7F\u7528\uFF1B\u4E5F\u7528\u4E8E\u67E5\u627E\u3001\u4FEE\u590D\u3001\u91CD\u65B0\u542F\u7528\u6216\u5347\u7EA7 profile \u63D2\u4EF6\uFF0C\u4EE5\u53CA\u68C0\u67E5\u5B83\u4EEC\u4E0E\u5F53\u524D DSH \u7248\u672C\u662F\u5426\u517C\u5BB9\u3002",
  genui: "\u901A\u8FC7 dsh-ui \u56F4\u680F\u5728\u5BF9\u8BDD\u4E2D\u6E32\u67D3\u754C\u9762\u3002\u53EF\u7528\u5185\u7F6E\u7EC4\u4EF6\u5C55\u793A\u5BF9\u6BD4\u3001\u6D41\u7A0B\u3001\u6B65\u9AA4\u3001\u72B6\u6001\u548C\u6570\u636E\uFF0C\u4E5F\u53EF\u7528\u81EA\u7531\u5E03\u5C40\u5236\u4F5C\u81EA\u5B9A\u4E49\u754C\u9762\u3001\u9884\u89C8\u3001\u7ED8\u56FE\u4E0E\u4EA4\u4E92\u5DE5\u5177\u3002",
  office: "\u521B\u5EFA\u3001\u8BFB\u53D6\u3001\u7F16\u8F91\u548C\u6821\u9A8C Word\u3001PowerPoint \u4E0E Excel \u6587\u4EF6\uFF1B\u6E32\u67D3 Office \u6587\u4EF6\u548C PDF\uFF1B\u6267\u884C\u683C\u5F0F\u8F6C\u6362\u6216\u516C\u5F0F\u91CD\u7B97\u3002\u5148\u52A0\u8F7D\u672C\u6280\u80FD\uFF0C\u4EE5\u542F\u7528 document_render\u3001document_convert \u548C document_recalculate\u3002",
  "official-plugins": "\u5F53\u7528\u6237\u8BE2\u95EE DSH \u81EA\u5E26\u63D2\u4EF6\u76F8\u5173\u95EE\u9898\u2014\u2014\u4F8B\u5982\u8F93\u5165\u3001\u601D\u8003\u6216\u6807\u9898\u663E\u793A\u3001\u4F1A\u8BDD\u641C\u7D22\u3001\u7EC8\u7AEF\u7B49\u80FD\u529B\u5982\u4F55\u4F7F\u7528\u3001\u662F\u5426\u652F\u6301\uFF0C\u6216\u67D0\u9879\u80FD\u529B\u7F3A\u5931\u3001\u5E94\u5F53\u8C03\u6574\u65F6\u2014\u2014\u68C0\u67E5\u5B98\u65B9\u63D2\u4EF6\u6E05\u5355\u4E0E\u8BF4\u660E\u3002",
  "personalized-pages": "\u5F53\u7528\u6237\u8981\u6C42\u5728\u8FD9\u4E2A\u5E94\u7528\u4E2D\u5236\u4F5C\u9875\u9762\u3001\u6807\u7B7E\u9875\u3001\u9762\u677F\u3001\u5DE5\u5177\u6216\u754C\u9762\uFF08\u5373\u4F7F\u53EA\u4F7F\u7528\u4E00\u6B21\uFF09\uFF0C\u6216\u5E0C\u671B\u4FDD\u7559\u3001\u4EE5\u540E\u56DE\u8BBF\u3001\u7EE7\u7EED\u4FEE\u6539\u65F6\uFF0C\u89C4\u5212\u53EF\u9009\u9875\u9762\u6216\u5C0F\u578B\u5DE5\u5177\u3002",
  "reverse-engineer-anything": "\u4F7F\u7528 REA \u9006\u5411\u539F\u751F\u7A0B\u5E8F\u3001\u6258\u7BA1\u7A0B\u5E8F\u3001Electron/JavaScript \u5E94\u7528\u3001\u6253\u5305\u7A0B\u5E8F\u3001\u56FA\u4EF6\u548C\u6D4F\u89C8\u5668\u76EE\u6807\uFF1B\u4E5F\u53EF\u4ECE\u5B9E\u65F6\u5B9E\u4F8B\u6216\u6293\u53D6\u7ED3\u679C\u6784\u5EFA Web \u5E94\u7528\u7684 Agent \u73AF\u5883\uFF08AgentEnv \u5305\uFF09\uFF0C\u4EE5\u53CA\u6309\u8BF7\u6C42\u6784\u5EFA\u5E26\u4EFB\u52A1\u7684 Linux \u684C\u9762\u5E94\u7528\u73AF\u5883\u3002\u9002\u5408\u7528\u5DF2\u4EA4\u4ED8\u4EA7\u7269\u6216\u6307\u5B9A\u8FD0\u884C\u65F6\u8BC1\u636E\u89E3\u91CA\u529F\u80FD\u3001\u6BD4\u8F83\u7248\u672C\u3001\u53CD\u7F16\u8BD1\u4EE3\u7801\u6216\u6307\u5BFC\u91CD\u5EFA\uFF1B\u666E\u901A\u6E90\u7801\u4ED3\u5E93\u7684\u67B6\u6784\u5206\u6790\u4E0D\u9700\u8981 REA\u3002"
};
function skillDescriptionZh(name, original) {
  return SKILL_DESCRIPTION_ZH[name] || original;
}

// client/mcp-copy.zh.ts
var GAEA_SIDECAR_SERVERS = /* @__PURE__ */ new Set(["gaea-cost", "gaea-proposal", "wenxue"]);
var MCP_TOOL_DESCRIPTION_ZH = {
  bash: "\u5728 Windows \u7684 Git Bash \u91CC\u6267\u884C\u547D\u4EE4\uFF08\u672C\u5DE5\u4F5C\u533A\u7684 shell\uFF1Bbash \u8BED\u6CD5\uFF0C\u975E PowerShell\uFF09\u3002\u6574\u6761\u547D\u4EE4\u4F5C\u4E00\u4E2A `cmd` \u5B57\u7B26\u4E32\u4F20\u5165\u3001\u5EFA\u8BAE\u7EDD\u5BF9\u8DEF\u5F84\uFF1B`cwd` \u4F20\u4F1A\u8BDD\u5DE5\u4F5C\u76EE\u5F55\u7684\u76D8\u7B26\u7EDD\u5BF9\u8DEF\u5F84\u2014\u2014\u4E0D\u7ED9\u65F6\u5728\u65C1\u8F66\u542F\u52A8\u6839\uFF08\u5BBF\u4E3B\u4ED3\u5E93\u6839\uFF0C\u4E0D\u662F\u4F1A\u8BDD\u5DE5\u4F5C\u533A\uFF09\u6267\u884C\u3002\u957F\u547D\u4EE4\uFF08\u8D85 6000 \u5B57\u7B26\uFF09\u81EA\u52A8\u843D\u4E34\u65F6 .sh \u811A\u672C\uFF1B\u5408\u5E76\u8F93\u51FA\u4E0A\u9650 128KB\uFF08\u7559\u5934 16KB\uFF0B\u5C3E 112KB\uFF0C\u4E2D\u95F4\u7701\u7565\u6807\u8BB0\uFF09\uFF1B\u975E UTF-8 \u8F93\u51FA\u6309 GB18030 \u89E3\u7801\uFF1B\u8D85\u65F6\u9ED8\u8BA4 300 \u79D2\uFF08\u4E0A\u9650 600 \u79D2\uFF09\uFF0C\u8FD4\u56DE\u6216\u8D85\u65F6\u6574\u68F5\u8FDB\u7A0B\u6811\u6536\u5C3E\u3002\u65E0\u6C99\u7BB1\u3001\u65E0\u5199\u57DF\u56F4\u680F\uFF08\u672C\u8FDB\u7A0B\u5B8C\u6574\u6743\u9650\uFF09\uFF1A\u9012\u5F52\u5220\u9664\uFF08rm -rf / rm -r / find -delete \u7C7B\uFF09\u88AB\u9759\u6001\u5206\u7C7B\u5668\u786C\u62E6\u2014\u2014\u76D8/\u5377\u6839\u3001\u7528\u6237\u4E3B\u76EE\u5F55\u672C\u8EAB\u3001cwd \u53CA\u5176\u7956\u5148\u3001cwd \u5185\u4EFB\u4F55\u8DEF\u5F84\u4E00\u5F8B\u62D2\u7EDD\u6267\u884C\uFF1Bcwd \u5916\u7684\u4E34\u65F6\u76EE\u5F55\u81EA\u884C\u6E05\u7406\uFF0C\u5B57\u9762\u6587\u4EF6\u53EF\u9010\u4E2A\u5220\uFF1B\u5E26\u53D8\u91CF\u6216\u901A\u914D\u7684\u76EE\u6807\u6309\u5931\u8D25\u5173\u95ED\u62D2\u7EDD\u3002heredoc \u672A\u95ED\u5408\u5347\u7EA7\u4E3A\u786C\u5931\u8D25\uFF0C\u7EDD\u4E0D\u6309\u6210\u529F\u4E0A\u62A5\u3002",
  edit_file: "\u7528 JSON \u53C2\u6570\u5728\u6587\u4EF6\u91CC\u505A\u7CBE\u786E\u539F\u6587\u66FF\u6362\uFF08\u4E0D\u7ECF shell\uFF0C\u5D4C\u5957\u5F15\u53F7\u3001\u53CD\u659C\u6760\u3001\u5B57\u9762 \\n/\\t \u539F\u6837\u5230\u8FBE\uFF09\u3002\u66FF\u6362\u6587\u672C\u53EF\u4E3A\u7A7A\u5373\u5220\u9664\uFF1Bold_string \u7F3A\u5931\u6216\u591A\u5904\u547D\u4E2D\u5373\u5931\u8D25\uFF08\u5168\u91CF\u66FF\u6362\u4F20 replace_all:true\uFF09\uFF0C\u627E\u4E0D\u5230\u539F\u6587\u65F6\u9519\u8BEF\u5217\u51FA\u6700\u63A5\u8FD1\u7684\u5019\u9009\u884C\u3002insert_before/insert_after \u5728\u552F\u4E00\u951A\u70B9\u524D\u540E\u63D2\u5165\uFF08\u951A\u70B9\u4FDD\u7559\uFF09\uFF0Cappend_end \u8FFD\u52A0\u5230\u6587\u4EF6\u5C3E\u3002\u4FDD\u7559\u539F\u7F16\u7801\uFF08GB18030/UTF-16\uFF09\u4E0E\u6587\u4EF6\u6743\u9650\uFF0C\u63D2\u5165\u6587\u672C\u6309\u6587\u4EF6\u539F\u6709\u6362\u884C\u98CE\u683C\uFF1B\u4E8C\u8FDB\u5236\u6587\u4EF6\u62D2\u7EDD\u3002\u591A\u5199\u8005\u5E76\u53D1\uFF08\u5E76\u884C\u5B50\u4EE3\u7406\u3001\u5DE5\u4F5C\u6D41\uFF09\u6539\u540C\u4E00\u6587\u4EF6\u5FC5\u987B\u4F20 expected_revision\uFF08read_file \u56DE\u6267 trailer \u91CC\u7684 sha256\uFF09\u2014\u2014\u4E0D\u4F20\u65F6\u522B\u4EBA\u5728\u8BFB\u53D6\u540E\u7684\u6539\u52A8\u4F1A\u88AB\u9759\u9ED8\u53E0\u52A0\u6216\u8986\u76D6\uFF0C\u53CC\u65B9\u90FD\u65E0\u611F\u77E5\u3002",
  file_search: "\u5728\u7ED9\u5B9A\u6587\u4EF6\u4E0E\u76EE\u5F55\u91CC\u505A\u5168\u6587\u68C0\u7D22\uFF08\u5927\u5C0F\u5199\u4E0D\u654F\u611F\u7684\u5B57\u9762\u5339\u914D\uFF0C\u53EA\u8BFB\uFF09\u3002\u6587\u672C\u6587\u4EF6\uFF08.md/.txt/.json/.csv/\u4EE3\u7801\u7B49\uFF1BUTF-8/GB18030/UTF-16\uFF09\u76F4\u63A5\u641C\uFF0C.docx \u8F6C\u6587\u672C\u540E\u641C\uFF0C.pdf \u8D70\u6587\u5B57\u5C42\uFF08\u626B\u63CF\u4EF6\u5982\u5B9E\u62A5\u672A\u641C\uFF09\uFF1B\u8868\u683C/PPT/\u4E8C\u8FDB\u5236/\u8D85\u5927\u6587\u4EF6\u8DF3\u8FC7\u5E76\u5728\u56DE\u6267\u70B9\u540D\u3002\u8DE8\u6A21\u5F0F\u5DE5\u4F5C\u7A7A\u95F4\u91CC\u68C0\u7D22\u9020\u4EF7\u6E05\u5355\u6574\u7406\u8868\u3001\u65B9\u6848\u7AE0\u8282\u5C31\u7528\u5B83\u2014\u2014\u6BD4 bash grep \u591A\u7ED3\u6784\u5316\u884C\u53F7\u4E0E\u591A\u6587\u4EF6\u6C47\u603B\uFF1B\u8981\u6B63\u5219\u7528 bash grep\u3002\u547D\u4E2D\u9ED8\u8BA4\u622A\u65AD 50 \u6761\uFF0C\u66F4\u591A\u65F6\u56DE\u6267\u6CE8\u660E\uFF1B\u4E0D\u5B58\u5728\u7684\u8DEF\u5F84\u4F1A\u5217\u51FA\uFF0C\u7EDD\u4E0D\u9759\u9ED8\u4E22\u5F03\u3002",
  list_files: "\u5217\u51FA\u8DEF\u5F84\u4E0B\u7684\u6587\u4EF6\u4E0E\u76EE\u5F55\uFF08\u786E\u5B9A\u6027\u3001\u53EA\u8BFB\u3001\u9012\u5F52\u5B50\u76EE\u5F55\uFF09\u3002\u76EE\u5F55\u4E5F\u5217\u51FA\uFF08\u5E26 / \u6807\u8BB0\uFF09\u2014\u2014\u7D20\u6750\u6587\u4EF6\u5939\u7684\u5B58\u5728\u6027\u68C0\u67E5\u7528\u5B83\u800C\u4E0D\u662F glob\u3002pattern \u662F\u76F8\u5BF9 path \u7684 glob\uFF08/ \u5206\u9694\uFF09\uFF1A`\u56FE\u4EF6/*.png` \u5339\u914D\u4E00\u5C42\u3001`\u56FE\u7EB8/\u660E\u7EC6/*.md` \u5339\u914D\u591A\u7EA7\u8DEF\u5F84\u3001`**/*.png` \u4EFB\u610F\u6DF1\u5EA6\u3001`\u65B9\u6848/**` \u6574\u68F5\u5B50\u6811\u3001`*assets*`\uFF08\u65E0\u659C\u6760\uFF09\u5339\u914D\u4EFB\u610F\u6DF1\u5EA6\u7684\u6761\u76EE\u540D\uFF1B\u5339\u914D\u5FFD\u7565\u5927\u5C0F\u5199\u3002include_dirs \u53EA\u63A7\u5236\u76EE\u5F55\u5217\u4E0D\u5217\uFF08\u9ED8\u8BA4\u5217\uFF09\uFF0C\u6587\u4EF6\u6052\u5217\u3002\u8F93\u51FA\u4E0A\u9650 500 \u6761\uFF08\u7F29\u5C0F pattern \u6216\u8DEF\u5F84\uFF09\u3002\u5EFA\u8BAE\u7EDD\u5BF9\u8DEF\u5F84\u3002",
  move_file: "\u79FB\u52A8\u6216\u91CD\u547D\u540D\u6587\u4EF6\uFF1B\u76EE\u6807\u7236\u76EE\u5F55\u6309\u9700\u521B\u5EFA\u3002\u76EE\u6807\u5DF2\u5B58\u5728\u5373\u5931\u8D25\uFF0C\u9664\u975E\u4F20 overwrite:true\u3002\u53EF\u8DE8\u5377\uFF08\u6539\u540D\u4E0D\u53EF\u65F6\u56DE\u9000\u590D\u5236\uFF0B\u5220\u9664\uFF09\u3002\u6E90\u5728\u5DE5\u4F5C\u7A7A\u95F4\u5185\uFF08\u5E26 .gaea/ \u6807\u8BB0\u7684\u76EE\u5F55\uFF09\u65F6\u76EE\u6807\u5FC5\u987B\u7559\u5728\u540C\u4E00\u5DE5\u4F5C\u7A7A\u95F4\u2014\u2014\u5F80\u5916\u642C\uFF08\u684C\u9762\u3001\u4E0B\u8F7D\u3001\u522B\u7684\u9879\u76EE\uFF09\u88AB\u62D2\uFF0C\u9664\u975E confirm:true\uFF1B\u7CFB\u7EDF\u4E34\u65F6\u76EE\u5F55\u7684\u6E90\u642C\u8FDB\u5DE5\u4F5C\u7A7A\u95F4\u4E0D\u53D7\u9650\u3002\u8986\u76D6\u6B63\u5F0F\u4EA4\u4ED8\u9762\u7684 Office \u4EF6\uFF08docx/xlsx/pptx\uFF09\u65F6\u65E7\u6587\u4EF6\u81EA\u52A8\u7559\u5FEB\u7167\u5230 .gaea/versions/\uFF08\u6309\u539F\u76F8\u5BF9\u8DEF\u5F84\u5206\u76EE\u5F55\u3001\u6587\u4EF6\u540D\u53D6\u65E7\u6587\u4EF6\u4FEE\u6539\u65F6\u95F4\uFF09\uFF0C\u56DE\u6267\u7ED9\u5FEB\u7167\u8DEF\u5F84\u2014\u2014\u540C\u540D\u6587\u4EF6\u53CD\u590D\u4EA4\u4ED8\u4E5F\u6709\u7248\u672C\u53EF\u56DE\u9000\u3002",
  read_file: '\u8BFB\u6587\u672C\u6587\u4EF6\uFF0C\u53EF\u9009\u884C\u504F\u79FB\u4E0E\u884C\u6570\u4E0A\u9650\u3002\u9ED8\u8BA4\u6BCF\u884C\u5E26\u7EDD\u5BF9 1 \u8D77\u884C\u53F7\u524D\u7F00\uFF08\u5982 `   42\u2192\u2026`\uFF09\uFF1B\u975E\u8D1F offset \u5411\u540E\u7FFB\u9875\uFF0C\u8D1F offset \u4ECE\u6587\u4EF6\u5C3E\u8D77\uFF08offset=-30 \u8FD4\u56DE\u5012\u6570 30 \u884C\u8D77\u7684\u5185\u5BB9\uFF09\uFF0Climit \u4ECD\u5C01\u9876\u8FD4\u56DE\u884C\u6570\uFF1Bline_numbers=false \u51FA\u539F\u6587\u3002Markdown \u4F20 `section`\uFF08\u6807\u9898\u53F7\u6216\u6807\u9898\u6587\u5B57\uFF0C\u5982 "3.2" \u6216 "\u98CE\u9669\u8BC4\u4F30"\uFF09\u6309\u7ED3\u6784\u6574\u8282\u8FD4\u56DE\u2014\u2014\u4E0D\u91C7\u6837\u3001\u6570\u5B57\u7CBE\u786E\uFF1Boffset\uFF08\u975E\u8D1F\uFF09\u968F\u540E\u5728\u8282\u5185\u7FFB\u9875\u3002\u65E0\u547D\u4E2D\u6807\u9898\u65F6\u62A5\u9519\u5E76\u5217\u51FA\u5168\u90E8\u6807\u9898\u4E0E\u884C\u53F7\uFF0C\u4E00\u6B21\u8C03\u7528\u770B\u6E05\u5168\u6587\u6863\u5927\u7EB2\u3002',
  write_file: '\u628A\u5185\u5BB9\u5199\u5230\u6307\u5B9A\u8DEF\u5F84\uFF08\u8986\u76D6\u5DF2\u6709\u5185\u5BB9\uFF09\uFF0C\u7236\u76EE\u5F55\u6309\u9700\u521B\u5EFA\u3002\u4F20 expected_revision\uFF08read_file \u56DE\u6267 trailer \u91CC\u7684 sha256\uFF1B\u65B0\u5EFA\u4F20 "absent"\uFF09\u5728\u6587\u4EF6\u81EA\u8BFB\u53D6\u540E\u88AB\u6539\u52A8\u65F6\u62D2\u7EDD\u5199\u5165\uFF1B\u8986\u76D6\u5DF2\u5B58\u5728\u6587\u4EF6\u65F6\u4FDD\u7559\u539F\u7F16\u7801\uFF08GB18030/UTF-16\uFF09\u3002\u91CD\u590D\u884C\u9000\u5316\u8F93\u51FA\u9ED8\u8BA4\u62D2\u7EDD\uFF0C\u6B4C\u8BCD/\u53E0\u53E5\u7C7B\u4F20 allow_repeats:true\u3002'
};
function mcpToolDescriptionZh(server, name, original) {
  if (!GAEA_SIDECAR_SERVERS.has(server.toLowerCase())) return original;
  return MCP_TOOL_DESCRIPTION_ZH[name] || original;
}

// client/index.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-toolbox";
var cachedProbes = {};
async function rpc(endpoint, payload) {
  const res = await fetch("/api/gaea-toolbox", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload: payload ?? {} })
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error("\u54CD\u5E94\u4E0D\u662F JSON");
  if (json.ok) return json.value;
  throw new Error(json.error && json.error.message || "\u8BF7\u6C42\u5931\u8D25");
}
function canonicalPresetId(value) {
  const id = String(value || "").trim();
  if (!id) return "";
  return id.startsWith("preset-") ? id : "preset-" + id;
}
function probeKey(presetId, rowId) {
  return canonicalPresetId(presetId) + "/" + rowId;
}
var PRESET_LABEL = {
  "preset-chat": "\u804A\u5929",
  "preset-standard": "\u901A\u7528",
  "preset-code": "\u7F16\u7A0B",
  "preset-cost": "\u9020\u4EF7",
  "preset-proposal": "\u65B9\u6848",
  "preset-wenxue": "\u6587\u5B66",
  "preset-redteam": "\u7EA2\u961F\u6A21\u5F0F",
  "preset-redteam-worker": "\u7EA2\u961F\u6267\u884C",
  "preset-pantheon": "\u4F17\u795E\u6BBF",
  "preset-pantheon-gaea": "Gaea \u5E2D",
  "preset-ptc": "\u7A0B\u5E8F\u5316\u8C03\u7528",
  "preset-minimal": "\u6781\u7B80",
  "preset-cordis": "\u5185\u6838\u5F00\u53D1"
};
var PRESET_ORDER = {
  "preset-chat": 10,
  "preset-standard": 20,
  "preset-code": 30,
  "preset-cost": 40,
  "preset-proposal": 50,
  "preset-wenxue": 60,
  "preset-pantheon": 70,
  "preset-pantheon-gaea": 80,
  "preset-ptc": 90,
  "preset-minimal": 100,
  "preset-cordis": 110,
  "preset-redteam": 120,
  "preset-redteam-worker": 130
};
var SKILL_SOURCE_LABEL = {
  bundled: "\u5E94\u7528\u5185\u7F6E",
  custom: "\u677F\u5757\u767B\u8BB0",
  "user-dsh": "\u7528\u6237\u76EE\u5F55",
  "user-agents": "\u7528\u6237\u76EE\u5F55",
  "project-dsh": "\u9879\u76EE\u76EE\u5F55",
  "project-agents": "\u9879\u76EE\u76EE\u5F55"
};
var WORKSPACES = [
  {
    id: "tools",
    label: "\u5DE5\u5177\u76EE\u5F55",
    hint: "\u6BCF\u9879\u5DE5\u5177\u53EA\u51FA\u73B0\u4E00\u6B21\uFF1B\u539F\u751F\u5B9A\u4E49\u6765\u81EA\u8FD0\u884C\u6811\uFF0CMCP \u5DE5\u5177\u6765\u81EA\u5B9E\u9645\u88C5\u914D\u9762\u3002",
    short: "\u552F\u4E00\u80FD\u529B"
  },
  {
    id: "skills",
    label: "\u6280\u80FD\u76EE\u5F55",
    hint: "\u540C\u540D\u6280\u80FD\u5408\u5E76\u5C55\u793A\uFF0C\u8986\u76D6\u677F\u5757\u6807\u5728\u884C\u5185\uFF1B\u677F\u5757\u767B\u8BB0\u9879\u5728\u539F\u5904\u7BA1\u7406\u542F\u505C\u3002",
    short: "\u80FD\u529B\u8BF4\u660E"
  },
  {
    id: "mcp",
    label: "MCP \u8FDE\u63A5",
    hint: "\u6309\u670D\u52A1\u805A\u5408\u914D\u7F6E\u3001\u63A2\u6D3B\u4E0E\u5DE5\u5177\u6E05\u5355\uFF1B\u542F\u505C\u5199\u5165\u914D\u7F6E\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548\u3002",
    short: "\u670D\u52A1\u4E0E\u63A2\u6D3B"
  }
];
function boardLabel(id, faces) {
  const canonical = canonicalPresetId(id);
  const runtimeName = faces?.[canonical]?.name?.trim();
  return runtimeName || PRESET_LABEL[canonical] || canonical.replace(/^preset-/, "") || "\u672A\u547D\u540D\u9884\u8BBE";
}
function boardRank(id, faces) {
  const canonical = canonicalPresetId(id);
  return faces?.[canonical]?.order ?? PRESET_ORDER[canonical] ?? 999;
}
function Icon({
  name,
  size = 18,
  className
}) {
  let body;
  switch (name) {
    case "brand":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 8.5h16v10H4Z" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8.5 8.5V6.2h7v2.3M9.5 13h5" })
      ] });
      break;
    case "tools":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 7h.01M17 7h.01M7 17h.01M17 17h.01" })
      ] });
      break;
    case "skills":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17Z" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 17a2.5 2.5 0 0 1 2.5-2.5H18M8.5 8h6M8.5 11h4.5" })
      ] });
      break;
    case "mcp":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "6", cy: "12", r: "2.3" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "18", cy: "6", r: "2.3" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "18", cy: "18", r: "2.3" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m8 11 8-4M8 13l8 4" })
      ] });
      break;
    case "search":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "10.8", cy: "10.8", r: "6.3" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m15.5 15.5 4.2 4.2" })
      ] });
      break;
    case "refresh":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M20 7v5h-5M4 17v-5h5" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.1 8.2A7.2 7.2 0 0 1 18.8 7M17.9 15.8A7.2 7.2 0 0 1 5.2 17" })
      ] });
      break;
    case "close":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m6 6 12 12M18 6 6 18" });
      break;
    case "check":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "12", r: "8.5" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m8.2 12.2 2.4 2.4 5.2-5.4" })
      ] });
      break;
    case "alert":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10.3 4.3 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 9v4.5M12 16.8h.01" })
      ] });
      break;
    case "clock":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "12", r: "8.5" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 7.3V12l3.2 2" })
      ] });
      break;
    case "off":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 3v8" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7.1 6.8a7 7 0 1 0 9.8 0" })
      ] });
      break;
    case "chevron":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m7 9 5 5 5-5" });
      break;
    case "folder":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.5 6.5h6l2 2h9v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" });
      break;
    case "terminal":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "3", y: "4.5", width: "18", height: "15", rx: "3" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m7 9 3 3-3 3M12.5 15H17" })
      ] });
      break;
    case "layers":
      body = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m12 3 9 5-9 5-9-5Z" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m3 12 9 5 9-5M3 16l9 5 9-5" })
      ] });
      break;
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", className, "aria-hidden": "true", children: body });
}
function statusIcon(state, size = 16) {
  if (state === "ready") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "check", size });
  if (state === "error" || state === "partial") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "alert", size });
  if (state === "off") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "off", size });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "clock", size });
}
function connectionState(entity, probes) {
  if (entity.runtimeOnly) return entity.tools.length ? "ready" : "idle";
  let enabled = 0;
  let online = 0;
  let failed = 0;
  for (const occurrence of entity.occurrences) {
    if (occurrence.row.disabled) continue;
    enabled += 1;
    const result = probes[probeKey(occurrence.presetId, occurrence.row.rowId)];
    if (!result) continue;
    if (result.ok) online += 1;
    else failed += 1;
  }
  if (enabled === 0) return "off";
  if (online === enabled) return "ready";
  if (online > 0 && failed > 0) return "partial";
  if (failed === enabled) return "error";
  return "idle";
}
function CoverageBand({ ids, names }) {
  if (!ids.length) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-coverage-empty", children: "\u672A\u8BC6\u522B\u8986\u76D6\u677F\u5757" });
  const shown = names.slice(0, 3);
  const rest = names.length - shown.length;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-coverage", "aria-label": `\u8986\u76D6\u677F\u5757\uFF1A${names.join("\u3001")}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-coverage-label", children: "\u8986\u76D6" }),
    shown.map((name, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-board-chip", children: name }, ids[index] + name)),
    rest > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gtb-board-more", title: names.join("\u3001"), children: [
      "+",
      rest
    ] }) : null
  ] });
}
function ToolRow({
  name,
  description,
  readOnly,
  source,
  coverage,
  coverageNames
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gtb-entity gtb-tool-entity gtb-card", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-entity-main", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-entity-title", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-kind-mark", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: source.startsWith("MCP") ? "mcp" : "tools", size: 15 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: name }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-source-tag", children: source }),
        readOnly ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u53EA\u8BFB" }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: description ? "" : "is-empty", title: description || void 0, children: description || "\u8FD9\u9879\u5DE5\u5177\u6CA1\u6709\u586B\u5199\u8BF4\u660E\u3002" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CoverageBand, { ids: coverage, names: coverageNames })
  ] });
}
function ToolboxPanel() {
  const [tab, setTab] = (0, import_react.useState)("tools");
  const [presets, setPresets] = (0, import_react.useState)([]);
  const [face, setFace] = (0, import_react.useState)(null);
  const [probes, setProbes] = (0, import_react.useState)(() => cachedProbes);
  const [probing, setProbing] = (0, import_react.useState)(false);
  const [loading, setLoading] = (0, import_react.useState)(true);
  const [error, setError] = (0, import_react.useState)("");
  const [notice, setNotice] = (0, import_react.useState)("");
  const [filter, setFilter] = (0, import_react.useState)("");
  const [viewFilter, setViewFilter] = (0, import_react.useState)("all");
  const [boardFilter, setBoardFilter] = (0, import_react.useState)("all");
  const [skillDetailKey, setSkillDetailKey] = (0, import_react.useState)(null);
  const [skillDetailLoadingFile, setSkillDetailLoadingFile] = (0, import_react.useState)(null);
  const [skillBodies, setSkillBodies] = (0, import_react.useState)({});
  const [busy, setBusy] = (0, import_react.useState)("");
  const noticeTimer = (0, import_react.useRef)(null);
  const mountedRef = (0, import_react.useRef)(true);
  const skillRequests = (0, import_react.useRef)(/* @__PURE__ */ new Set());
  const skillCloseRef = (0, import_react.useRef)(null);
  const loadInventory = (0, import_react.useCallback)(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const inv = await rpc("inventory");
      const normalizedFace = inv.face ? { ...inv.face, presets: inv.face.presets.map((p) => ({ ...p, id: canonicalPresetId(p.id) })) } : null;
      setPresets(inv.presets.map((p) => ({ ...p, id: canonicalPresetId(p.id) })));
      setFace(normalizedFace);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);
  const runProbe = (0, import_react.useCallback)(async () => {
    setProbing(true);
    setError("");
    try {
      const r = await rpc("probe");
      const map = {};
      for (const item of r.results) {
        const normalized = { ...item, presetId: canonicalPresetId(item.presetId) };
        map[probeKey(normalized.presetId, normalized.rowId)] = normalized;
      }
      cachedProbes = map;
      setProbes(map);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setProbing(false);
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void loadInventory();
    void runProbe();
  }, [loadInventory, runProbe]);
  (0, import_react.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    };
  }, []);
  (0, import_react.useEffect)(() => {
    if (!skillDetailKey) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setSkillDetailKey(null);
    };
    window.addEventListener("keydown", onKeyDown);
    const focusTimer = window.setTimeout(() => skillCloseRef.current?.focus(), 0);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [skillDetailKey]);
  const flash = (message) => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = window.setTimeout(() => {
      setNotice("");
      noticeTimer.current = null;
    }, 5e3);
  };
  const refreshAll = () => {
    void loadInventory(true);
    void runProbe();
  };
  const faceBy = (0, import_react.useMemo)(() => {
    const map = {};
    for (const entry of face?.presets || []) map[canonicalPresetId(entry.id)] = entry;
    return map;
  }, [face]);
  const mergedPresets = (0, import_react.useMemo)(() => {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const preset of presets) {
      const id = canonicalPresetId(preset.id);
      out.push({ ...preset, id, face: faceBy[id] });
      seen.add(id);
    }
    for (const entry of face?.presets || []) {
      const id = canonicalPresetId(entry.id);
      if (!seen.has(id)) {
        out.push({ id, mcpRows: [], skills: [], face: entry });
        seen.add(id);
      }
    }
    return out.sort((a, b) => boardRank(a.id, faceBy) - boardRank(b.id, faceBy) || boardLabel(a.id, faceBy).localeCompare(boardLabel(b.id, faceBy), "zh-CN"));
  }, [face?.presets, faceBy, presets]);
  const toggleMcp = async (presetId, row) => {
    const key = probeKey(presetId, row.rowId);
    setBusy(key);
    setError("");
    try {
      await rpc("toggleMcp", { preset: presetId, rowId: row.rowId, enable: row.disabled });
      flash(`${boardLabel(presetId, faceBy)} / ${row.serverName || row.rowId} \u5DF2${row.disabled ? "\u542F\u7528" : "\u505C\u7528"}\u2014\u2014\u914D\u7F6E\u5DF2\u5199\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548`);
      await loadInventory(true);
      if (row.disabled) void runProbe();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy("");
    }
  };
  const toggleSkill = async (presetId, skill) => {
    const key = probeKey(presetId, skill.dirName);
    setBusy(key);
    setError("");
    try {
      await rpc("toggleSkill", { preset: presetId, dir: skill.dir, enable: !skill.enabled });
      flash(`${skill.name} \u5DF2${skill.enabled ? "\u505C\u7528" : "\u542F\u7528"}\u2014\u2014\u914D\u7F6E\u5DF2\u5199\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548`);
      await loadInventory(true);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy("");
    }
  };
  const nativeTools = (0, import_react.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    for (const preset of mergedPresets) {
      for (const tool of preset.face?.native || []) {
        const description = nativeToolDescriptionZh(tool.name, tool.description || "");
        let entry = map.get(tool.name);
        if (!entry) {
          entry = { name: tool.name, description: "", readOnly: false, hits: 0, coverage: /* @__PURE__ */ new Set() };
          map.set(tool.name, entry);
        }
        entry.hits += 1;
        entry.coverage.add(preset.id);
        entry.readOnly ||= !!tool.readOnly;
        if (!entry.description || description.length > entry.description.length) entry.description = description;
      }
    }
    return [...map.values()].map((entry) => ({ ...entry, coverage: [...entry.coverage] })).sort((a, b) => b.hits - a.hits || a.name.localeCompare(b.name));
  }, [mergedPresets]);
  const mcpTools = (0, import_react.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    const add = (server, tool, coverageId, fallbackFull) => {
      const full = "full" in tool && tool.full || fallbackFull || `mcp__${server}__${tool.name}`;
      const key = full.toLowerCase();
      const description = mcpToolDescriptionZh(server, tool.name, tool.description || "");
      let entry = map.get(key);
      if (!entry) {
        entry = { key, name: tool.name, full, server, description, readOnly: false, hits: 0, coverage: /* @__PURE__ */ new Set() };
        map.set(key, entry);
      }
      entry.hits += 1;
      entry.coverage.add(coverageId);
      entry.readOnly ||= !!tool.readOnly;
      if (description.length > entry.description.length) entry.description = description;
    };
    for (const preset of mergedPresets) {
      for (const [server, tools] of Object.entries(preset.face?.mcp || {})) {
        const managed = preset.mcpRows.filter((row) => (row.serverName || row.rowId).toLowerCase() === server.toLowerCase());
        if (managed.length > 0 && !managed.some((row) => !row.disabled)) continue;
        for (const tool of tools) add(server, tool, preset.id);
      }
    }
    for (const preset of mergedPresets) {
      for (const row of preset.mcpRows) {
        if (row.disabled) continue;
        const server = row.serverName || row.rowId;
        const faceBucket = Object.entries(preset.face?.mcp || {}).find(([key]) => key.toLowerCase() === server.toLowerCase())?.[1];
        if (faceBucket && faceBucket.length > 0) continue;
        const result = probes[probeKey(preset.id, row.rowId)];
        if (!result?.ok) continue;
        for (const tool of result.tools || []) add(server, tool, preset.id, `mcp__${server}__${tool.name}`);
      }
    }
    return [...map.values()].map((entry) => ({ ...entry, coverage: [...entry.coverage] })).sort((a, b) => b.hits - a.hits || a.full.localeCompare(b.full));
  }, [mergedPresets, probes]);
  const skillEntities = (0, import_react.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    const ensure = (name, description) => {
      const key = name.trim().toLowerCase();
      const localized = skillDescriptionZh(name, description || "");
      let entry = map.get(key);
      if (!entry) {
        entry = { key, name, description: localized, sources: /* @__PURE__ */ new Set(), coverage: /* @__PURE__ */ new Set(), modelInvocable: true, occurrences: [] };
        map.set(key, entry);
      } else if (localized.length > entry.description.length) {
        entry.description = localized;
      }
      return entry;
    };
    for (const preset of mergedPresets) {
      for (const skill of preset.face?.skills || []) {
        const entry = ensure(skill.name, skill.description);
        entry.sources.add(skill.source || "other");
        entry.coverage.add(preset.id);
        entry.modelInvocable &&= skill.modelInvocable;
      }
      for (const skill of preset.skills) {
        const entry = ensure(skill.name, skill.description);
        entry.sources.add("custom");
        entry.coverage.add(preset.id);
        entry.occurrences.push({ presetId: preset.id, skill });
      }
    }
    return [...map.values()].map((entry) => ({
      ...entry,
      sources: [...entry.sources],
      coverage: [...entry.coverage],
      occurrences: [...entry.occurrences].sort((a, b) => boardRank(a.presetId, faceBy) - boardRank(b.presetId, faceBy))
    })).sort((a, b) => Number(b.occurrences.length > 0) - Number(a.occurrences.length > 0) || a.name.localeCompare(b.name));
  }, [faceBy, mergedPresets]);
  (0, import_react.useEffect)(() => {
    if (!skillDetailKey) return;
    const entity = skillEntities.find((entry) => entry.key === skillDetailKey);
    const first = entity?.occurrences[0];
    if (!entity || !first) return;
    const file = first.skill.skillFile;
    if (skillBodies[entity.key]?.file === file) return;
    const requestKey = entity.key + "|" + file;
    if (skillRequests.current.has(requestKey)) return;
    skillRequests.current.add(requestKey);
    setSkillDetailLoadingFile(file);
    void rpc("readSkill", { skillFile: file }).then((result) => {
      if (!mountedRef.current) return;
      setSkillBodies((current) => ({ ...current, [entity.key]: { file, text: result.text } }));
    }).catch((error2) => {
      if (!mountedRef.current) return;
      setSkillBodies((current) => ({
        ...current,
        [entity.key]: { file, text: "\u8BFB\u53D6\u5931\u8D25: " + String(error2.message || error2) }
      }));
    }).finally(() => {
      skillRequests.current.delete(requestKey);
      if (mountedRef.current) setSkillDetailLoadingFile((current) => current === file ? null : current);
    });
  }, [skillBodies, skillDetailKey, skillEntities]);
  const connections = (0, import_react.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    const addTool = (entry, server, tool, fallbackFull) => {
      const full = "full" in tool && tool.full || fallbackFull || `mcp__${server}__${tool.name}`;
      const key = full.toLowerCase();
      if (!entry.tools.has(key)) {
        entry.tools.set(key, { name: tool.name, full, server, description: mcpToolDescriptionZh(server, tool.name, tool.description || ""), readOnly: !!tool.readOnly });
      }
    };
    for (const preset of mergedPresets) {
      for (const row of preset.mcpRows) {
        const serverName = row.serverName || row.rowId;
        const key = serverName.toLowerCase() + "|" + row.command.toLowerCase();
        let entry = map.get(key);
        if (!entry) {
          entry = {
            key,
            serverName,
            rowId: row.rowId,
            command: row.command || "",
            toolCallTimeoutMs: row.toolCallTimeoutMs,
            failOnStartupError: row.failOnStartupError,
            occurrences: [],
            coverage: /* @__PURE__ */ new Set(),
            tools: /* @__PURE__ */ new Map(),
            runtimeOnly: false
          };
          map.set(key, entry);
        }
        entry.occurrences.push({ presetId: preset.id, row });
        entry.coverage.add(preset.id);
      }
    }
    for (const preset of mergedPresets) {
      for (const [server, tools] of Object.entries(preset.face?.mcp || {})) {
        const managed = preset.mcpRows.filter((row) => (row.serverName || row.rowId).toLowerCase() === server.toLowerCase());
        if (managed.length > 0 && !managed.some((row) => !row.disabled)) continue;
        const candidates = [...map.values()].filter((entry2) => entry2.serverName.toLowerCase() === server.toLowerCase());
        const matching = candidates.find((entry2) => entry2.occurrences.some((occ) => occ.presetId === preset.id)) || candidates.find((entry2) => entry2.occurrences.some((occ) => occ.presetId === preset.id && !occ.row.disabled)) || candidates[0];
        const entry = matching || (() => {
          const key = "runtime|" + server.toLowerCase();
          let created = map.get(key);
          if (!created) {
            created = {
              key,
              serverName: server,
              rowId: "runtime",
              command: "",
              toolCallTimeoutMs: null,
              failOnStartupError: null,
              occurrences: [],
              coverage: /* @__PURE__ */ new Set(),
              tools: /* @__PURE__ */ new Map(),
              runtimeOnly: true
            };
            map.set(key, created);
          }
          return created;
        })();
        entry.coverage.add(preset.id);
        for (const tool of tools) addTool(entry, server, tool);
      }
    }
    for (const preset of mergedPresets) {
      for (const row of preset.mcpRows) {
        if (row.disabled) continue;
        const server = row.serverName || row.rowId;
        const result = probes[probeKey(preset.id, row.rowId)];
        if (!result?.ok || !result.tools?.length) continue;
        const faceBucket = Object.entries(preset.face?.mcp || {}).find(([key]) => key.toLowerCase() === server.toLowerCase())?.[1];
        if (faceBucket && faceBucket.length > 0) continue;
        const entry = map.get(server.toLowerCase() + "|" + row.command.toLowerCase());
        if (!entry) continue;
        entry.coverage.add(preset.id);
        for (const tool of result.tools) addTool(entry, server, tool, `mcp__${server}__${tool.name}`);
      }
    }
    return [...map.values()].map((entry) => ({ ...entry, coverage: [...entry.coverage], tools: [...entry.tools.values()] })).sort((a, b) => a.serverName.localeCompare(b.serverName));
  }, [mergedPresets, probes]);
  const connectionStates = (0, import_react.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    for (const entity of connections) map.set(entity.key, connectionState(entity, probes));
    return map;
  }, [connections, probes]);
  const hasProbeSnapshot = Object.keys(probes).length > 0;
  const probePending = probing && !hasProbeSnapshot;
  const totalMcpTools = mcpTools.length;
  const availableTools = nativeTools.length + totalMcpTools;
  const onlineConnections = connections.filter((entry) => ["ready", "partial"].includes(connectionStates.get(entry.key) || "idle")).length;
  const offConnections = connections.filter((entry) => connectionStates.get(entry.key) === "off").length;
  const managedSkills = skillEntities.filter((entry) => entry.occurrences.length > 0).length;
  const readonlySkills = skillEntities.length - managedSkills;
  const managedPresets = mergedPresets.filter((preset) => preset.face || preset.mcpRows.length || preset.skills.length).length;
  const tabCount = (id) => {
    if (id === "tools") return probePending ? "\u2026" : availableTools;
    if (id === "skills") return skillEntities.length;
    return connections.length;
  };
  const boardOptions = (0, import_react.useMemo)(() => {
    return mergedPresets.filter((preset) => {
      if (tab === "tools") return !!preset.face?.native.length || Object.values(preset.face?.mcp || {}).some((items) => items.length > 0) || preset.mcpRows.length > 0;
      if (tab === "skills") return !!preset.face?.skills.length || preset.skills.length > 0;
      return !!Object.values(preset.face?.mcp || {}).some((items) => items.length > 0) || preset.mcpRows.length > 0;
    });
  }, [mergedPresets, tab]);
  const namesFor = (0, import_react.useCallback)((ids) => {
    return [...ids].sort((a, b) => boardRank(a, faceBy) - boardRank(b, faceBy)).map((id) => boardLabel(id, faceBy));
  }, [faceBy]);
  const query = filter.trim().toLowerCase();
  const boardNameMatches = (0, import_react.useCallback)((ids) => !query || ids.some((id) => boardLabel(id, faceBy).toLowerCase().includes(query)), [faceBy, query]);
  const inBoard = (0, import_react.useCallback)((ids) => boardFilter === "all" || ids.includes(boardFilter), [boardFilter]);
  const visibleNativeTools = (0, import_react.useMemo)(() => {
    if (tab !== "tools" || !["all", "native"].includes(viewFilter)) return [];
    return nativeTools.filter(
      (entry) => inBoard(entry.coverage) && (!query || `${entry.name} ${entry.description} ${entry.readOnly ? "\u53EA\u8BFB" : ""}`.toLowerCase().includes(query) || boardNameMatches(entry.coverage))
    );
  }, [boardNameMatches, inBoard, nativeTools, query, tab, viewFilter]);
  const visibleMcpTools = (0, import_react.useMemo)(() => {
    if (tab !== "tools" || !["all", "mcp"].includes(viewFilter)) return [];
    return mcpTools.filter(
      (entry) => inBoard(entry.coverage) && (!query || `${entry.full} ${entry.name} ${entry.server} ${entry.description} ${entry.readOnly ? "\u53EA\u8BFB" : ""}`.toLowerCase().includes(query) || boardNameMatches(entry.coverage))
    );
  }, [boardNameMatches, inBoard, mcpTools, query, tab, viewFilter]);
  const visibleSkills = (0, import_react.useMemo)(() => {
    if (tab !== "skills") return [];
    return skillEntities.filter((entry) => {
      if (!inBoard(entry.coverage)) return false;
      if (viewFilter === "managed" && entry.occurrences.length === 0) return false;
      if (viewFilter === "readonly" && entry.occurrences.length > 0) return false;
      if (!query) return true;
      const sourceText = entry.sources.map((source) => SKILL_SOURCE_LABEL[source] || source).join(" ");
      return `${entry.name} ${entry.description} ${sourceText}`.toLowerCase().includes(query) || boardNameMatches(entry.coverage);
    });
  }, [boardNameMatches, inBoard, query, skillEntities, tab, viewFilter]);
  const visibleConnections = (0, import_react.useMemo)(() => {
    if (tab !== "mcp") return [];
    return connections.filter((entry) => {
      if (!inBoard(entry.coverage)) return false;
      const state = connectionStates.get(entry.key) || "idle";
      if (viewFilter === "ready" && !["ready", "partial"].includes(state)) return false;
      if (viewFilter === "attention" && !["error", "idle"].includes(state)) return false;
      if (viewFilter === "off" && state !== "off") return false;
      if (!query) return true;
      const toolsText = entry.tools.map((tool) => `${tool.name} ${tool.full} ${tool.description}`).join(" ");
      return `${entry.serverName} ${entry.rowId} ${entry.command} ${toolsText}`.toLowerCase().includes(query) || boardNameMatches(entry.coverage);
    });
  }, [boardNameMatches, connectionStates, connections, inBoard, query, tab, viewFilter]);
  const activeWorkspace = WORKSPACES.find((entry) => entry.id === tab) || WORKSPACES[0];
  const statusOptions = tab === "tools" ? [
    { id: "all", label: "\u5168\u90E8", count: availableTools },
    { id: "native", label: "\u539F\u751F", count: nativeTools.length },
    { id: "mcp", label: "MCP", count: mcpTools.length }
  ] : tab === "skills" ? [
    { id: "all", label: "\u5168\u90E8", count: skillEntities.length },
    { id: "managed", label: "\u53EF\u7BA1\u7406", count: managedSkills },
    { id: "readonly", label: "\u53EA\u8BFB", count: readonlySkills }
  ] : [
    { id: "all", label: "\u5168\u90E8", count: connections.length },
    { id: "ready", label: "\u5728\u7EBF", count: onlineConnections },
    { id: "attention", label: "\u5F85\u5904\u7406", count: connections.filter((entry) => ["error", "idle"].includes(connectionStates.get(entry.key) || "idle")).length },
    { id: "off", label: "\u5DF2\u505C\u7528", count: offConnections }
  ];
  const selectTab = (next) => {
    setTab(next);
    setViewFilter("all");
    setBoardFilter("all");
  };
  const hasFilters = query.length > 0 || viewFilter !== "all" || boardFilter !== "all";
  const clearFilters = () => {
    setFilter("");
    setViewFilter("all");
    setBoardFilter("all");
  };
  const visibleCount = tab === "tools" ? visibleNativeTools.length + visibleMcpTools.length : tab === "skills" ? visibleSkills.length : visibleConnections.length;
  const totalCount = tab === "tools" ? availableTools : tab === "skills" ? skillEntities.length : connections.length;
  const onlineHint = connections.length === 0 ? "\u6682\u65E0 MCP \u670D\u52A1" : offConnections === connections.length ? "\u5168\u90E8\u5DF2\u505C\u7528" : onlineConnections === connections.length - offConnections ? "\u5168\u90E8\u5728\u4F4D" : probing && !hasProbeSnapshot ? "\u63A2\u6D3B\u8FDB\u884C\u4E2D" : `${offConnections ? `${offConnections} \u6761\u5DF2\u505C\u7528` : `${connections.length - onlineConnections} \u6761\u5F85\u5904\u7406`}`;
  const emptyTitle = hasFilters ? "\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5185\u5BB9" : tab === "tools" ? "\u5F53\u524D\u6CA1\u6709\u5DE5\u5177\u9762\u6570\u636E" : tab === "skills" ? "\u6CA1\u6709\u53D1\u73B0\u6280\u80FD" : "\u5F53\u524D\u914D\u7F6E\u91CC\u6CA1\u6709 MCP \u8FDE\u63A5";
  const emptyDescription = hasFilters ? "\u8BD5\u8BD5\u66F4\u77ED\u7684\u540D\u79F0\u3001\u8BF4\u660E\u6216\u677F\u5757\u540D\uFF0C\u6216\u8005\u6E05\u9664\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u3002" : tab === "tools" ? "\u8FD0\u884C\u6811\u80FD\u529B\u9762\u672A\u5C31\u7EEA\u65F6\u8FD9\u91CC\u4F1A\u662F\u7A7A\u7684\uFF1B\u542F\u7528 MCP \u8FDE\u63A5\u540E\uFF0C\u63A2\u6D3B\u7ED3\u679C\u4E5F\u4F1A\u8FDB\u5165\u76EE\u5F55\u3002" : tab === "skills" ? "\u5404\u677F\u5757\u90FD\u6CA1\u6709\u88C5\u914D\u6280\u80FD\uFF1B\u767B\u8BB0\u6280\u80FD\u76EE\u5F55\u540E\uFF0C\u5B83\u4EEC\u4F1A\u5728\u8FD9\u91CC\u5408\u5E76\u5C55\u793A\u3002" : "\u5F53\u524D\u8BFB\u53D6\u5230\u7684\u9884\u8BBE\u4E2D\u6CA1\u6709 MCP \u8FDE\u63A5\u3002";
  const detailSkill = skillDetailKey ? skillEntities.find((entry) => entry.key === skillDetailKey) : void 0;
  const detailSkillFirst = detailSkill?.occurrences[0];
  const detailSkillBody = detailSkill && detailSkillFirst && skillBodies[detailSkill.key]?.file === detailSkillFirst.skill.skillFile ? skillBodies[detailSkill.key] : null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-root", "aria-busy": loading || probing, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: STYLES }),
    notice ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-notice", role: "status", "aria-live": "polite", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "check", size: 16 }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: notice })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-shell", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-topbar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-identity", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-mark", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "brand", size: 26 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-id-text", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-kicker", children: "\u80FD\u529B\u7D22\u5F15 / CAPABILITY INDEX" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "\u5DE5\u5177\u7BB1" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u628A\u91CD\u590D\u7684\u8BB0\u5F55\u6536\u6210\u4E00\u5F20\u6E05\u695A\u7684\u7D22\u5F15\uFF1A\u6BCF\u9879\u80FD\u529B\u53EA\u51FA\u73B0\u4E00\u6B21\uFF0C\u8986\u76D6\u54EA\u4E9B\u677F\u5757\u4E00\u773C\u53EF\u89C1\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-header-side", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-summary", "aria-label": "\u5DE5\u5177\u7BB1\u6982\u89C8", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u72EC\u7ACB\u5DE5\u5177" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: probePending ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-metric-pending", children: "\u2014" }) : availableTools }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: probePending ? "\u6B63\u5728\u63E1\u624B" : `\u539F\u751F ${nativeTools.length} \xB7 MCP ${totalMcpTools}` })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5728\u7EBF\u8FDE\u63A5" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                probePending ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-metric-pending", children: "\u2014" }) : onlineConnections,
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: probePending ? ` / ${connections.length}` : ` / ${connections.length}` })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: probePending ? "\u63A2\u6D3B\u8FDB\u884C\u4E2D" : onlineHint })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u72EC\u7ACB\u6280\u80FD" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: skillEntities.length }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                "\u53EF\u7BA1\u7406 ",
                managedSkills,
                " \xB7 \u53EA\u8BFB ",
                readonlySkills
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FD0\u884C\u9884\u8BBE" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: managedPresets }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u5DF2\u6309\u8FD0\u884C id \u5F52\u5E76" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gtb-refresh" + (loading || probing ? " is-busy" : ""),
              onClick: refreshAll,
              disabled: loading || probing,
              "aria-label": loading || probing ? "\u6B63\u5728\u5237\u65B0\u5DE5\u5177\u7BB1" : "\u5237\u65B0\u5DE5\u5177\u7BB1",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "refresh", size: 15 }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: loading || probing ? "\u5237\u65B0\u4E2D" : "\u5237\u65B0" })
              ]
            }
          )
        ] })
      ] }),
      error ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-error", role: "alert", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "alert", size: 17 }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: error }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn gtb-btn-quiet", onClick: refreshAll, children: "\u91CD\u65B0\u540C\u6B65" })
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-workspace", "aria-label": "\u5DE5\u5177\u7BB1\u5DE5\u4F5C\u533A", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-workspace-bar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", { className: "gtb-nav", "aria-label": "\u5DE5\u5177\u7BB1\u5DE5\u4F5C\u533A", children: WORKSPACES.map((workspace) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gtb-nav-item" + (tab === workspace.id ? " is-active" : ""),
              onClick: () => selectTab(workspace.id),
              "aria-current": tab === workspace.id ? "page" : void 0,
              title: workspace.hint,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-nav-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: workspace.id, size: 17 }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: workspace.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-nav-count", "aria-label": workspace.id === "tools" && probePending ? "\u6B63\u5728\u63A2\u6D3B" : `${tabCount(workspace.id)} \u9879`, children: tabCount(workspace.id) })
              ]
            },
            workspace.id
          )) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gtb-filter", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "search", size: 16 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-filter-label", children: "\u641C\u7D22" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "input",
              {
                type: "text",
                placeholder: "\u5DE5\u5177\u540D\u3001\u8BF4\u660E\u3001\u670D\u52A1\u6216\u677F\u5757",
                value: filter,
                onChange: (event) => setFilter(event.target.value),
                "aria-label": "\u641C\u7D22\u5DE5\u5177\u7BB1\u5185\u5BB9"
              }
            ),
            filter ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-filter-clear", onClick: () => setFilter(""), "aria-label": "\u6E05\u9664\u641C\u7D22\u6587\u5B57", title: "\u6E05\u9664\u641C\u7D22\u6587\u5B57", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "close", size: 14 }) }) : null
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-canvas", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-canvas-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-heading", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-eyebrow", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  String(WORKSPACES.findIndex((entry) => entry.id === tab) + 1).padStart(2, "0"),
                  " / 03"
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\xB7" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: activeWorkspace.short })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: activeWorkspace.label }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: activeWorkspace.hint })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-merge-note", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-merge-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "layers", size: 17 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u53BB\u91CD\u53E3\u5F84" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: tab === "tools" ? "\u540C\u540D\u539F\u751F\u5DE5\u5177\u4E0E\u540C\u4E00\u6761 MCP \u5DE5\u5177\u5404\u81EA\u53EA\u4FDD\u7559\u4E00\u9879\u3002" : tab === "skills" ? "\u540C\u540D\u6280\u80FD\u5408\u5E76\uFF1B\u542F\u505C\u4ECD\u5199\u56DE\u5404\u81EA\u7684\u677F\u5757\u767B\u8BB0\u3002" : "\u540C\u4E00\u670D\u52A1\u5408\u5E76\u6210\u4E00\u6761\u8FDE\u63A5\uFF0C\u63A2\u6D3B\u7ED3\u679C\u6309\u6240\u5C5E\u677F\u5757\u5206\u522B\u4FDD\u7559\u3002" })
              ] })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-control-bar", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-status-filter", role: "group", "aria-label": tab === "mcp" ? "\u6309\u8FDE\u63A5\u72B6\u6001\u7B5B\u9009" : "\u6309\u80FD\u529B\u7C7B\u578B\u7B5B\u9009", children: statusOptions.map((option) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
              "button",
              {
                type: "button",
                className: viewFilter === option.id ? "is-active" : "",
                "aria-pressed": viewFilter === option.id,
                onClick: () => setViewFilter(option.id),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: option.label }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: option.count })
                ]
              },
              option.id
            )) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-board-flat", role: "group", "aria-label": "\u6309\u8986\u76D6\u677F\u5757\u7B5B\u9009", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-board-flat-label", children: "\u8986\u76D6\u677F\u5757" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: boardFilter === "all" ? "is-active" : "", "aria-pressed": boardFilter === "all", onClick: () => setBoardFilter("all"), children: "\u5168\u90E8" }),
              boardOptions.map((preset) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "button",
                {
                  type: "button",
                  className: boardFilter === preset.id ? "is-active" : "",
                  "aria-pressed": boardFilter === preset.id,
                  onClick: () => setBoardFilter(preset.id),
                  children: boardLabel(preset.id, faceBy)
                },
                preset.id
              ))
            ] })
          ] }),
          loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-loading", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-sr-only", children: "\u8BFB\u53D6\u914D\u7F6E\u4E2D\u2026" }),
            [0, 1, 2, 3].map((index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-skeleton", "aria-hidden": "true", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-orb" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-line is-short" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-line is-mid" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-line is-tiny" })
            ] }, index))
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            probing ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-progress", role: "status", "aria-live": "polite", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-progress-dot", "aria-hidden": "true" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6B63\u5728\u63A2\u6D3B MCP \u670D\u52A1\u5E76\u8BFB\u53D6\u5DE5\u5177\u6E05\u5355\uFF1B\u65E7\u7684\u5DE5\u5177\u76EE\u5F55\u4F1A\u7EE7\u7EED\u4FDD\u7559\u5230\u65B0\u7ED3\u679C\u56DE\u6765\u3002" })
            ] }) : null,
            visibleCount === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-empty", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-empty-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: hasFilters ? "search" : tab, size: 24 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: emptyTitle }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: emptyDescription }),
              hasFilters ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn", onClick: clearFilters, children: "\u6E05\u9664\u7B5B\u9009" }) : null
            ] }) : null,
            tab === "tools" && visibleCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-results", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-result-meta", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  "\u5F53\u524D\u663E\u793A ",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: visibleCount }),
                  " / ",
                  totalCount,
                  " \u9879\u72EC\u7ACB\u80FD\u529B"
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8986\u76D6\u677F\u5757\u6309\u8FD0\u884C\u987A\u5E8F\u6392\u5217" })
              ] }),
              visibleNativeTools.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-index", "aria-label": "\u539F\u751F\u5DE5\u5177", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-index-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-index-no", children: "01" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u539F\u751F\u5DE5\u5177" }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u7531\u8FD0\u884C\u6811\u76F4\u63A5\u88C5\u914D\uFF1B\u540C\u4E00\u5DE5\u5177\u51FA\u73B0\u5728\u591A\u4E2A\u9884\u8BBE\u65F6\u5408\u5E76\u4E3A\u4E00\u884C\u3002" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-index-count", children: visibleNativeTools.length })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-index-body", children: visibleNativeTools.map((tool) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  ToolRow,
                  {
                    name: tool.name,
                    description: tool.description,
                    readOnly: tool.readOnly,
                    source: "\u539F\u751F",
                    coverage: tool.coverage,
                    coverageNames: namesFor(tool.coverage)
                  },
                  tool.name
                )) })
              ] }) : null,
              visibleMcpTools.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-index", "aria-label": "MCP \u5DE5\u5177", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-index-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-index-no", children: "02" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "MCP \u5DE5\u5177" }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6765\u81EA\u5B9E\u9645\u88C5\u914D\u7684\u670D\u52A1\uFF1B\u5B8C\u6574\u51FD\u6570\u540D\u4FDD\u6301\u552F\u4E00\uFF0C\u8FDE\u63A5\u7BA1\u7406\u5728\u300CMCP \u8FDE\u63A5\u300D\u3002" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-index-count", children: visibleMcpTools.length })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-index-body", children: visibleMcpTools.map((tool) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  ToolRow,
                  {
                    name: tool.full,
                    description: tool.description,
                    readOnly: tool.readOnly,
                    source: "MCP \xB7 " + tool.server,
                    coverage: tool.coverage,
                    coverageNames: namesFor(tool.coverage)
                  },
                  tool.key
                )) })
              ] }) : null
            ] }) : null,
            tab === "skills" && visibleCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-results", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-index", "aria-label": "\u6280\u80FD\u5E93", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-index-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-index-no", children: "01" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u6280\u80FD\u5E93" }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u540C\u540D\u6280\u80FD\u53EA\u5217\u4E00\u6B21\uFF1B\u6B63\u6587\u3001\u8DEF\u5F84\u4E0E\u542F\u505C\u8303\u56F4\u5728\u8BE6\u60C5\u5F39\u7A97\u91CC\u96C6\u4E2D\u67E5\u770B\u3002" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-index-count", children: visibleSkills.length })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-index-body", children: visibleSkills.map((entry) => {
                  const sourceLabels = entry.sources.map((source) => SKILL_SOURCE_LABEL[source] || source || "\u5176\u4ED6\u6765\u6E90");
                  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gtb-entity gtb-skill-entity gtb-card", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-entity-main", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-entity-title", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-kind-mark is-skill", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "skills", size: 15 }) }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: entry.name }),
                        sourceLabels.map((label) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-source-tag", children: label }, label)),
                        entry.modelInvocable ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u4E0D\u8FDB\u6A21\u578B\u76EE\u5F55" })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: entry.description ? "" : "is-empty", title: entry.description || void 0, children: entry.description || "\u8FD9\u9879\u6280\u80FD\u6CA1\u6709\u586B\u5199\u8BF4\u660E\u3002" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-entity-side", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CoverageBand, { ids: entry.coverage, names: namesFor(entry.coverage) }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                        "button",
                        {
                          type: "button",
                          className: "gtb-btn gtb-btn-compact",
                          onClick: () => setSkillDetailKey(entry.key),
                          "aria-haspopup": "dialog",
                          children: [
                            "\u67E5\u770B\u8BE6\u60C5",
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "chevron", size: 14 })
                          ]
                        }
                      )
                    ] })
                  ] }, entry.key);
                }) })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-note", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u5199\u5165\u8BF4\u660E" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u505C\u7528\u4F1A\u628A\u8BE5\u677F\u5757\u767B\u8BB0\u76EE\u5F55\u79FB\u51FA customSkillDirs\uFF0C\u6587\u4EF6\u4FDD\u6301\u4E0D\u52A8\uFF1B\u53D8\u66F4\u5728\u65B0\u4F1A\u8BDD\u751F\u6548\u3002\u8FD0\u884C\u6811\u63D0\u4F9B\u7684\u5171\u7528\u6280\u80FD\u53EA\u8BFB\u3002" })
              ] })
            ] }) : null,
            tab === "mcp" && visibleCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-results", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-mcp-list", children: visibleConnections.map((entry) => {
                const state = connectionStates.get(entry.key) || "idle";
                const successful = entry.occurrences.filter((occurrence) => !occurrence.row.disabled).map((occurrence) => probes[probeKey(occurrence.presetId, occurrence.row.rowId)]).find((result) => result?.ok);
                const enabled = entry.occurrences.filter((occurrence) => !occurrence.row.disabled).length;
                const online = entry.occurrences.filter((occurrence) => {
                  const result = probes[probeKey(occurrence.presetId, occurrence.row.rowId)];
                  return !occurrence.row.disabled && result?.ok;
                }).length;
                const statusText = state === "off" ? "\u5DF2\u505C\u7528" : state === "ready" ? entry.runtimeOnly ? "\u8FD0\u884C\u6811\u5728\u4F4D" : `\u5728\u4F4D \xB7 ${entry.tools.length} \u4E2A\u5DE5\u5177${successful ? ` \xB7 ${successful.ms}ms` : ""}` : state === "partial" ? `${online} / ${enabled} \u5728\u7EBF` : state === "error" ? "\u63A2\u6D3B\u5931\u8D25" : probing ? "\u63A2\u6D3B\u4E2D" : "\u672A\u63A2\u6D3B";
                return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gtb-mcp-card gtb-card is-" + state, "aria-label": `${entry.serverName} MCP \u8FDE\u63A5`, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-mcp-head", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-service-identity", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-status-orb is-" + state, "aria-hidden": "true", children: statusIcon(state, 17) }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-title-stack", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-title", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: entry.serverName }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-inline-code", children: entry.rowId })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: entry.runtimeOnly ? "\u7531\u8FD0\u884C\u6811\u88C5\u914D\uFF0C\u53EA\u8BFB\u5C55\u793A\uFF1B\u672A\u5728\u8865\u4E01\u6E05\u5355\u91CC\u627E\u5230\u53EF\u542F\u505C\u884C\u3002" : "\u914D\u7F6E\u3001\u63A2\u6D3B\u4E0E\u5DE5\u5177\u76EE\u5F55\u96C6\u4E2D\u5728\u8FD9\u4E00\u5F20\u5361\u5185\u3002" })
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-actions", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gtb-badge" + (state === "ready" || state === "partial" ? " ok" : state === "error" ? " bad" : state === "off" ? " off" : ""), children: [
                        statusIcon(state, 13),
                        statusText
                      ] }),
                      entry.occurrences.length === 1 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                        "button",
                        {
                          type: "button",
                          className: "gtb-btn",
                          onClick: () => void toggleMcp(entry.occurrences[0].presetId, entry.occurrences[0].row),
                          disabled: busy === probeKey(entry.occurrences[0].presetId, entry.occurrences[0].row.rowId),
                          children: busy === probeKey(entry.occurrences[0].presetId, entry.occurrences[0].row.rowId) ? "\u5199\u5165\u4E2D\u2026" : entry.occurrences[0].row.disabled ? "\u542F\u7528" : "\u505C\u7528"
                        }
                      ) : null
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-mcp-facts", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DE5\u5177" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: entry.tools.length })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8C03\u7528\u8D85\u65F6" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: entry.toolCallTimeoutMs ? `${Math.round(entry.toolCallTimeoutMs / 1e3)}s` : "\u9ED8\u8BA4" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u542F\u52A8\u7B56\u7565" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: entry.failOnStartupError === false ? "\u5931\u8D25\u4E0D\u963B\u65AD" : entry.failOnStartupError === true ? "\u5931\u8D25\u5373\u62A5\u9519" : "\u8FD0\u884C\u6811\u9ED8\u8BA4" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-fact-coverage", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CoverageBand, { ids: entry.coverage, names: namesFor(entry.coverage) }) })
                  ] }),
                  entry.command ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-command", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "terminal", size: 15 }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: entry.command })
                  ] }) : null,
                  entry.occurrences.length > 1 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-multi-actions", children: entry.occurrences.map((occurrence) => {
                    const key = probeKey(occurrence.presetId, occurrence.row.rowId);
                    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gtb-btn gtb-btn-compact", onClick: () => void toggleMcp(occurrence.presetId, occurrence.row), disabled: busy === key, children: [
                      boardLabel(occurrence.presetId, faceBy),
                      " \xB7 ",
                      busy === key ? "\u5199\u5165\u4E2D\u2026" : occurrence.row.disabled ? "\u542F\u7528" : "\u505C\u7528"
                    ] }, key);
                  }) }) : null,
                  entry.occurrences.map((occurrence) => {
                    const result = probes[probeKey(occurrence.presetId, occurrence.row.rowId)];
                    if (!result || result.ok || occurrence.row.disabled) return null;
                    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-inline-error", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "alert", size: 17 }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                          boardLabel(occurrence.presetId, faceBy),
                          "\u63A2\u6D3B\u672A\u901A\u8FC7"
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
                          result.error || "\u8FDE\u63A5\u672A\u8FD4\u56DE\u53EF\u7528\u7ED3\u679C",
                          "\uFF08",
                          result.ms,
                          "ms\uFF09"
                        ] })
                      ] })
                    ] }, occurrence.presetId + occurrence.row.rowId);
                  }),
                  entry.tools.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-tool-details", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-details-head", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-details-label", children: "\u5DE5\u5177\u6E05\u5355" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-details-count", children: entry.tools.length }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5168\u90E8\u5E73\u94FA" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "gtb-tools", children: entry.tools.map((tool) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "gtb-tool", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-tool-head", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { title: tool.full, children: tool.name }),
                        tool.readOnly ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u53EA\u8BFB" }) : null
                      ] }),
                      tool.description ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { title: tool.description, children: tool.description }) : null
                    ] }, tool.full)) })
                  ] }) : state === "ready" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-muted-line", children: "\u8FDE\u63A5\u5728\u4F4D\uFF0C\u4F46\u670D\u52A1\u6CA1\u6709\u66B4\u9732\u4EFB\u4F55\u5DE5\u5177\u3002" }) : null
                ] }, entry.key);
              }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-note", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u751F\u6548\u8303\u56F4" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u542F\u505C\u901A\u8FC7\u53D7\u63A7\u884C\u7F16\u8F91\u5199\u5165\u914D\u7F6E\u5E76\u70ED\u91CD\u8F7D\uFF1B\u5DF2\u8FD0\u884C\u7684\u4F1A\u8BDD\u4FDD\u6301\u539F\u914D\u7F6E\u3002\u5DE5\u5177\u76EE\u5F55\u53EA\u663E\u793A\u5F53\u524D\u5B9E\u9645\u88C5\u914D\u7684\u5DE5\u5177\u3002" })
              ] })
            ] }) : null
          ] })
        ] })
      ] })
    ] }),
    detailSkill ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "div",
      {
        className: "gtb-modal-backdrop",
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) setSkillDetailKey(null);
        },
        children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-skill-modal", role: "dialog", "aria-modal": "true", "aria-labelledby": "gtb-skill-modal-title", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-modal-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-modal-identity", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-modal-mark", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "skills", size: 20 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-modal-kicker", children: "\u6280\u80FD\u8BE6\u60C5" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { id: "gtb-skill-modal-title", children: detailSkill.name }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-modal-tags", children: [
                  detailSkill.sources.map((source) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-source-tag", children: SKILL_SOURCE_LABEL[source] || source || "\u5176\u4ED6\u6765\u6E90" }, source)),
                  detailSkill.modelInvocable ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u4E0D\u8FDB\u6A21\u578B\u76EE\u5F55" })
                ] })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { ref: skillCloseRef, type: "button", className: "gtb-modal-close", onClick: () => setSkillDetailKey(null), "aria-label": "\u5173\u95ED\u6280\u80FD\u8BE6\u60C5", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "close", size: 18 }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-modal-body", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-modal-summary", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: detailSkill.description ? "" : "is-empty", children: detailSkill.description || "\u8FD9\u9879\u6280\u80FD\u6CA1\u6709\u586B\u5199\u8BF4\u660E\u3002" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CoverageBand, { ids: detailSkill.coverage, names: namesFor(detailSkill.coverage) })
            ] }),
            detailSkill.occurrences.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-modal-section", "aria-label": "\u542F\u505C\u8303\u56F4", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-modal-section-head", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u542F\u505C\u8303\u56F4" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                    detailSkill.occurrences.length,
                    " \u4E2A\u677F\u5757\u53EF\u5728\u6B64\u7BA1\u7406"
                  ] })
                ] }),
                detailSkill.coverage.length > detailSkill.occurrences.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                  "\u53E6\u6709 ",
                  detailSkill.coverage.length - detailSkill.occurrences.length,
                  " \u4E2A\u677F\u5757\u7531\u8FD0\u884C\u6811\u63D0\u4F9B\uFF0C\u53EA\u8BFB\u5C55\u793A\u3002"
                ] }) : null
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-occurrence-list", children: detailSkill.occurrences.map((occurrence) => {
                const key = probeKey(occurrence.presetId, occurrence.skill.dirName);
                return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-occurrence", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-board-chip", children: boardLabel(occurrence.presetId, faceBy) }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { title: occurrence.skill.skillFile, children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "folder", size: 13 }),
                      occurrence.skill.skillFile
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "gtb-btn gtb-btn-compact",
                      onClick: () => void toggleSkill(occurrence.presetId, occurrence.skill),
                      disabled: busy === key,
                      children: busy === key ? "\u5199\u5165\u4E2D\u2026" : "\u505C\u7528"
                    }
                  )
                ] }, occurrence.presetId + occurrence.skill.dir);
              }) })
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-modal-readonly", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u8FD0\u884C\u6811\u53EA\u8BFB" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FD9\u9879\u6280\u80FD\u7531\u5E94\u7528\u6216\u5F53\u524D\u8FD0\u884C\u6811\u76F4\u63A5\u63D0\u4F9B\uFF0C\u6CA1\u6709\u53EF\u5199\u56DE\u7684\u677F\u5757\u767B\u8BB0\u8DEF\u5F84\u3002" })
            ] }),
            detailSkillFirst ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-modal-section gtb-modal-source", "aria-label": "\u6280\u80FD\u6B63\u6587", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-modal-section-head", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6280\u80FD\u6B63\u6587" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "SKILL.md" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { title: detailSkillFirst.skill.skillFile, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { name: "folder", size: 13 }),
                  detailSkillFirst.skill.skillFile
                ] })
              ] }),
              detailSkillBody ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "gtb-pre", tabIndex: 0, "aria-label": `${detailSkill.name} \u6B63\u6587`, children: detailSkillBody.text }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-pre gtb-pre-loading", role: "status", children: skillDetailLoadingFile === detailSkillFirst.skill.skillFile ? "\u8BFB\u53D6\u6B63\u6587\u4E2D\u2026" : "\u51C6\u5907\u8BFB\u53D6\u2026" })
            ] }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { className: "gtb-modal-foot", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u505C\u7528\u53EA\u4F1A\u79FB\u9664\u677F\u5757\u767B\u8BB0\uFF0C\u4E0D\u5220\u9664\u6280\u80FD\u6587\u4EF6\uFF1B\u53D8\u66F4\u5728\u65B0\u4F1A\u8BDD\u751F\u6548\u3002" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn", onClick: () => setSkillDetailKey(null), children: "\u5173\u95ED" })
          ] })
        ] })
      }
    ) : null
  ] });
}
var STYLES = `
.gtb-root{
  --gtb-paper:var(--dsw-alias-bg-base);
  --gtb-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 82%,var(--gtb-paper));
  --gtb-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 95%,var(--gtb-paper));
  --gtb-surface-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gtb-surface-strong));
  --gtb-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --gtb-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 19%,transparent);
  --gtb-sheen:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);
  --gtb-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 67%,var(--gtb-paper));
  --gtb-accent:var(--dsw-alias-state-business-primary);
  --gtb-accent-wash:color-mix(in srgb,var(--gtb-accent) 9%,transparent);
  --gtb-success:color-mix(in srgb,var(--dsw-alias-state-success-primary) 68%,var(--dsw-alias-label-primary));
  --gtb-danger:color-mix(in srgb,var(--dsw-alias-state-error-primary) 68%,var(--dsw-alias-label-primary));
  --gtb-ink:var(--dsw-alias-tooltip-bg);
  --gtb-on-ink:var(--dsw-alias-tooltip-label);
  --gtb-accent-on-ink:color-mix(in srgb,var(--gtb-accent) 48%,var(--gtb-on-ink));
  --gtb-sans:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC","Microsoft YaHei UI",sans-serif);
  --gtb-mono:var(--dsw-font-family-mono,"Cascadia Code","SFMono-Regular",Consolas,monospace);
  --gtb-ease:cubic-bezier(.22,.78,.22,1);
  position:relative;isolation:isolate;width:100%;height:100%;min-height:0;overflow:hidden;
  container-type:inline-size;container-name:gaea-toolbox;color:var(--dsw-alias-label-primary);
  font-family:var(--gtb-sans);font-size:13px;line-height:1.5;
  background:
    radial-gradient(920px 430px at 8% -16%,color-mix(in srgb,var(--gtb-accent) 12%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gtb-paper) 96%,var(--gtb-surface-soft)),var(--gtb-paper));
}
.gtb-root *,.gtb-root *::before,.gtb-root *::after{box-sizing:border-box;}
.gtb-root button,.gtb-root input,.gtb-root select{font:inherit;}
.gtb-root button,.gtb-root summary{touch-action:manipulation;}
.gtb-root :is(button,input,select,summary,[tabindex]):focus-visible{outline:2px solid var(--gtb-accent);outline-offset:2px;}
.gtb-root::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:.25;
  background-image:linear-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 13%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 13%,transparent) 1px,transparent 1px);
  background-size:32px 32px;-webkit-mask-image:linear-gradient(to bottom,var(--gtb-ink),transparent 58%);mask-image:linear-gradient(to bottom,var(--gtb-ink),transparent 58%);}
.gtb-shell{position:relative;z-index:0;width:min(100%,1560px);height:100%;min-height:0;margin:0 auto;display:flex;flex-direction:column;gap:14px;padding:22px 30px 24px;animation:gtb-enter .42s var(--gtb-ease) both;}
.gtb-topbar{display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0;}
.gtb-identity{min-width:0;display:flex;align-items:center;gap:14px;}
.gtb-mark{width:56px;height:56px;flex:none;display:grid;place-items:center;border-radius:18px;background:linear-gradient(145deg,color-mix(in srgb,var(--gtb-ink) 87%,var(--gtb-accent)),var(--gtb-ink));color:var(--gtb-accent-on-ink);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gtb-on-ink) 12%,transparent),0 22px 40px -24px color-mix(in srgb,var(--gtb-ink) 74%,transparent);}
.gtb-id-text{min-width:0;}
.gtb-kicker{color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:9.5px;font-weight:680;letter-spacing:.13em;}
.gtb-id-text h1{margin:3px 0 2px;font-size:38px;font-weight:740;line-height:1;letter-spacing:-.052em;text-wrap:balance;}
.gtb-id-text p{margin:0;max-width:68ch;color:var(--gtb-muted);font-size:12.5px;line-height:1.55;text-wrap:pretty;}
.gtb-header-side{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:18px;}
.gtb-summary{min-width:0;display:grid;grid-template-columns:repeat(4,minmax(88px,1fr));}
.gtb-metric{min-width:0;padding:2px 17px;border-left:1px solid var(--gtb-line);}
.gtb-metric:first-child{border-left:0;}
.gtb-metric>span{display:block;color:var(--gtb-muted);font-size:10.5px;font-weight:630;letter-spacing:.035em;white-space:nowrap;}
.gtb-metric strong{display:block;margin-top:4px;font-family:var(--gtb-mono);font-size:26px;font-weight:650;line-height:1;letter-spacing:-.045em;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gtb-metric strong small{font-size:12px;font-weight:520;letter-spacing:0;color:var(--gtb-muted);}
.gtb-metric-pending{color:var(--gtb-muted);font-weight:520;letter-spacing:0;}
.gtb-metric>small{display:block;margin-top:4px;color:var(--gtb-muted);font-size:10.5px;white-space:nowrap;}
.gtb-refresh{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:0 13px;border:1px solid var(--gtb-line-strong);border-radius:11px;background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);font-size:12px;font-weight:630;cursor:pointer;box-shadow:inset 0 1px 0 var(--gtb-sheen);transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);}
.gtb-refresh:hover:not(:disabled){border-color:color-mix(in srgb,var(--gtb-accent) 38%,var(--gtb-line-strong));background:color-mix(in srgb,var(--gtb-accent) 6%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-refresh:active:not(:disabled){transform:translateY(0);}
.gtb-refresh:disabled{opacity:.55;cursor:not-allowed;}
.gtb-refresh.is-busy svg{animation:gtb-spin 1s linear infinite;}
.gtb-notice{position:absolute;top:86px;right:30px;z-index:20;max-width:min(470px,calc(100% - 32px));display:flex;align-items:center;gap:9px;padding:10px 13px;border-radius:12px;background:var(--gtb-ink);color:var(--gtb-on-ink);font-size:12px;line-height:1.5;box-shadow:0 22px 46px -24px color-mix(in srgb,var(--gtb-ink) 78%,transparent);animation:gtb-toast-in .22s var(--gtb-ease) both;}
.gtb-notice svg{flex:none;color:var(--gtb-accent-on-ink);}
.gtb-error{flex:none;display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--gtb-danger) 28%,var(--gtb-line));border-radius:12px;background:color-mix(in srgb,var(--gtb-danger) 8%,var(--gtb-surface-strong));font-size:12px;}
.gtb-error>svg{flex:none;color:var(--gtb-danger);}
.gtb-error>span{min-width:0;overflow-wrap:anywhere;}
.gtb-error .gtb-btn{margin-left:auto;flex:none;}
.gtb-workspace{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--gtb-line);border-radius:22px;background:var(--gtb-surface-strong);box-shadow:inset 0 1px 0 var(--gtb-sheen),0 36px 82px -60px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);animation:gtb-enter .48s .04s var(--gtb-ease) both;}
.gtb-workspace-bar{flex:none;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 14px;background:linear-gradient(180deg,var(--gtb-surface-soft),color-mix(in srgb,var(--gtb-surface-soft) 42%,transparent));border-bottom:1px solid var(--gtb-line);}
.gtb-nav{min-width:0;display:flex;align-items:center;gap:4px;padding:4px;border-radius:13px;background:var(--gtb-surface-soft);box-shadow:inset 0 0 0 1px var(--gtb-line);}
.gtb-nav-item{position:relative;min-width:0;min-height:36px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 12px 0 10px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--gtb-muted);font-size:12.5px;font-weight:610;white-space:nowrap;cursor:pointer;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);}
.gtb-nav-item strong{font-weight:inherit;}
.gtb-nav-item:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--gtb-accent) 5%,transparent);}
.gtb-nav-item:active{transform:translateY(1px);}
.gtb-nav-item.is-active{border-color:var(--gtb-ink);background:var(--gtb-ink);color:var(--gtb-on-ink);box-shadow:0 9px 18px -16px color-mix(in srgb,var(--gtb-ink) 72%,transparent);}
.gtb-nav-icon{width:18px;height:18px;flex:none;display:grid;place-items:center;color:var(--gtb-muted);}
.gtb-nav-item.is-active .gtb-nav-icon{color:var(--gtb-accent-on-ink);}
.gtb-nav-count{min-width:22px;height:20px;display:inline-grid;place-items:center;padding:0 6px;border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.5px;font-weight:610;font-variant-numeric:tabular-nums;}
.gtb-nav-item.is-active .gtb-nav-count{background:color-mix(in srgb,var(--gtb-on-ink) 14%,transparent);color:var(--gtb-on-ink);}
.gtb-filter{width:min(100%,340px);min-height:38px;display:flex;align-items:center;gap:7px;padding:0 9px;border:1px solid var(--gtb-line);border-radius:11px;background:color-mix(in srgb,var(--gtb-surface-strong) 88%,transparent);color:var(--gtb-muted);transition:border-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease),color .18s var(--gtb-ease);}
.gtb-filter:focus-within{border-color:color-mix(in srgb,var(--gtb-accent) 42%,var(--gtb-line-strong));box-shadow:0 0 0 3px var(--gtb-accent-wash);color:var(--dsw-alias-label-primary);}
.gtb-filter>svg{flex:none;}
.gtb-filter-label{flex:none;padding-right:7px;border-right:1px solid var(--gtb-line);color:var(--gtb-muted);font-size:10.5px;font-weight:650;letter-spacing:.04em;}
.gtb-filter input{width:100%;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;padding:8px 0;outline:0;}
.gtb-root .gtb-filter input:focus-visible{outline:0;}
.gtb-filter input::placeholder{color:var(--gtb-muted);opacity:.82;}
.gtb-filter-clear{width:26px;height:26px;flex:none;display:grid;place-items:center;padding:0;border:0;border-radius:7px;background:transparent;color:var(--gtb-muted);cursor:pointer;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease);}
.gtb-filter-clear:hover{color:var(--dsw-alias-label-primary);background:var(--gtb-surface-soft);}
.gtb-canvas{flex:1;min-height:0;min-width:0;overflow-y:auto;padding:22px 24px 28px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent) transparent;}
.gtb-canvas::-webkit-scrollbar{width:8px;}
.gtb-canvas::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);background-clip:padding-box;}
.gtb-canvas-head{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:17px;}
.gtb-heading{min-width:0;}
.gtb-eyebrow{display:flex;align-items:center;gap:7px;color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-weight:680;letter-spacing:.1em;}
.gtb-heading h2{margin:4px 0 4px;font-size:25px;font-weight:720;line-height:1.1;letter-spacing:-.036em;}
.gtb-heading p{margin:0;max-width:72ch;color:var(--gtb-muted);font-size:12px;line-height:1.6;text-wrap:pretty;}
.gtb-merge-note{max-width:390px;flex:none;display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--gtb-line);border-radius:13px;background:color-mix(in srgb,var(--gtb-accent-wash) 62%,var(--gtb-surface-strong));}
.gtb-merge-icon{width:30px;height:30px;flex:none;display:grid;place-items:center;border-radius:9px;background:var(--gtb-accent-wash);color:var(--gtb-accent);}
.gtb-merge-note strong{display:block;font-size:11.5px;font-weight:680;line-height:1.35;}
.gtb-merge-note div>span{display:block;margin-top:2px;color:var(--gtb-muted);font-size:10.5px;line-height:1.5;text-wrap:pretty;}
.gtb-control-bar{display:flex;align-items:center;justify-content:space-between;gap:12px 14px;flex-wrap:wrap;margin-bottom:15px;padding-bottom:14px;border-bottom:1px solid var(--gtb-line);}
.gtb-status-filter{min-width:0;display:flex;align-items:center;gap:3px;padding:3px;border:1px solid var(--gtb-line);border-radius:11px;background:var(--gtb-surface-soft);overflow-x:auto;}
.gtb-status-filter button{min-height:31px;display:inline-flex;align-items:center;gap:7px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--gtb-muted);font-size:11.5px;font-weight:620;cursor:pointer;white-space:nowrap;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease);}
.gtb-status-filter button small{min-width:18px;display:inline-grid;place-items:center;color:inherit;font-family:var(--gtb-mono);font-size:9.5px;opacity:.72;font-variant-numeric:tabular-nums;}
.gtb-status-filter button:hover{color:var(--dsw-alias-label-primary);}
.gtb-status-filter button.is-active{background:var(--gtb-surface-strong);color:var(--gtb-accent);box-shadow:inset 0 1px 0 var(--gtb-sheen),0 6px 14px -12px color-mix(in srgb,var(--dsw-alias-label-primary) 48%,transparent);}
.gtb-board-flat{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:wrap;}
.gtb-board-flat-label{padding-right:7px;color:var(--gtb-muted);font-size:10px;font-weight:660;letter-spacing:.04em;white-space:nowrap;}
.gtb-board-flat button{min-height:30px;padding:0 9px;border:1px solid var(--gtb-line);border-radius:8px;background:var(--gtb-surface-strong);color:var(--gtb-muted);font-size:10.8px;font-weight:620;line-height:1;white-space:nowrap;cursor:pointer;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);}
.gtb-board-flat button:hover{color:var(--dsw-alias-label-primary);border-color:var(--gtb-line-strong);background:color-mix(in srgb,var(--gtb-accent) 5%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-board-flat button:active{transform:translateY(0);}
.gtb-board-flat button.is-active{color:var(--gtb-accent);border-color:color-mix(in srgb,var(--gtb-accent) 34%,var(--gtb-line));background:var(--gtb-accent-wash);}
.gtb-progress{position:relative;display:flex;align-items:center;gap:9px;margin:-2px 0 16px;padding:9px 12px 10px;overflow:hidden;border:1px solid color-mix(in srgb,var(--gtb-accent) 22%,var(--gtb-line));border-radius:11px;background:linear-gradient(90deg,var(--gtb-accent-wash),color-mix(in srgb,var(--gtb-accent-wash) 16%,transparent));font-size:11.5px;line-height:1.5;}
.gtb-progress::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:linear-gradient(90deg,transparent,var(--gtb-accent),transparent);animation:gtb-scan 1.45s var(--gtb-ease) infinite;}
.gtb-progress-dot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--gtb-accent);box-shadow:0 0 0 4px var(--gtb-accent-wash);animation:gtb-pulse 1.3s ease-in-out infinite;}
.gtb-results{display:grid;gap:18px;}
.gtb-result-meta{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:-4px;color:var(--gtb-muted);font-size:10.5px;}
.gtb-result-meta strong{color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-weight:650;}
.gtb-index{min-width:0;}
.gtb-index-head{display:flex;align-items:center;gap:11px;margin-bottom:9px;padding:0 2px;}
.gtb-index-no{width:28px;height:28px;flex:none;display:grid;place-items:center;border:1px solid var(--gtb-line);border-radius:8px;color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:9.5px;font-weight:680;background:var(--gtb-accent-wash);}
.gtb-index-head>div{min-width:0;flex:1;}
.gtb-index-head h3{margin:0;font-size:14px;font-weight:690;line-height:1.35;letter-spacing:-.012em;}
.gtb-index-head p{margin:2px 0 0;color:var(--gtb-muted);font-size:10.8px;line-height:1.45;text-wrap:pretty;}
.gtb-index-count{flex:none;color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:11px;font-variant-numeric:tabular-nums;}
.gtb-index-body{overflow:hidden;border:1px solid var(--gtb-line);border-radius:16px;background:var(--gtb-surface-strong);box-shadow:inset 0 1px 0 var(--gtb-sheen);}
.gtb-card{position:relative;min-width:0;transition:background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease);}
.gtb-entity{display:grid;grid-template-columns:minmax(0,1fr) minmax(215px,.54fr);align-items:center;gap:20px;padding:14px 16px;border-bottom:1px solid var(--gtb-line);}
.gtb-entity:last-child{border-bottom:0;}
.gtb-entity:hover{background:color-mix(in srgb,var(--gtb-accent) 3.8%,var(--gtb-surface-strong));}
.gtb-entity-main{min-width:0;}
.gtb-entity-title{min-width:0;display:flex;align-items:center;gap:7px;flex-wrap:wrap;}
.gtb-kind-mark{width:27px;height:27px;flex:none;display:grid;place-items:center;border-radius:8px;background:var(--gtb-surface-soft);color:var(--gtb-muted);box-shadow:inset 0 0 0 1px var(--gtb-line);}
.gtb-kind-mark.is-skill{background:var(--gtb-accent-wash);color:var(--gtb-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 17%,transparent);}
.gtb-entity-title code{min-width:0;color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-size:11.7px;font-weight:640;line-height:1.5;overflow-wrap:anywhere;}
.gtb-entity-title strong{min-width:0;font-size:13.5px;font-weight:680;line-height:1.4;letter-spacing:-.01em;overflow-wrap:anywhere;}
.gtb-source-tag{display:inline-flex;align-items:center;min-height:20px;padding:1px 6px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gtb-muted);font-size:9.5px;font-weight:620;line-height:1.2;white-space:nowrap;}
.gtb-entity-main p{margin:6px 0 0 34px;max-width:92ch;color:color-mix(in srgb,var(--dsw-alias-label-primary) 78%,var(--gtb-muted));font-size:11.5px;line-height:1.55;text-wrap:pretty;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;}
.gtb-entity-main p.is-empty{font-style:italic;opacity:.72;}
.gtb-coverage{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:wrap;}
.gtb-coverage-label{color:var(--gtb-muted);font-size:9.5px;font-weight:650;letter-spacing:.04em;}
.gtb-board-chip{display:inline-flex;align-items:center;min-height:21px;padding:1px 7px;border:1px solid var(--gtb-line);border-radius:6px;background:var(--gtb-surface-soft);color:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--gtb-muted));font-size:9.8px;font-weight:610;line-height:1.2;white-space:nowrap;}
.gtb-board-more{display:inline-grid;place-items:center;min-width:24px;height:21px;padding:0 5px;border-radius:6px;background:var(--gtb-accent-wash);color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:9.5px;font-weight:650;cursor:help;}
.gtb-coverage-empty{color:var(--gtb-muted);font-size:10px;}
.gtb-badge{min-height:23px;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:2px 7px;border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gtb-muted);font-size:9.8px;font-weight:630;line-height:1.2;white-space:nowrap;}
.gtb-badge svg{width:13px;height:13px;flex:none;}
.gtb-badge.ok{color:var(--gtb-success);background:color-mix(in srgb,var(--gtb-success) 10%,transparent);}
.gtb-badge.bad{color:var(--gtb-danger);background:color-mix(in srgb,var(--gtb-danger) 10%,transparent);}
.gtb-badge.off{opacity:.72;}
.gtb-btn{min-height:32px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 11px;border:1px solid var(--gtb-line-strong);border-radius:9px;background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);font-size:11.5px;font-weight:620;line-height:1;white-space:nowrap;cursor:pointer;transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),transform .18s var(--gtb-ease),color .18s var(--gtb-ease);}
.gtb-btn:hover:not(:disabled){border-color:color-mix(in srgb,var(--gtb-accent) 38%,var(--gtb-line-strong));background:color-mix(in srgb,var(--gtb-accent) 6%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-btn:active:not(:disabled){transform:translateY(0);}
.gtb-btn:disabled{opacity:.5;cursor:not-allowed;}
.gtb-btn-compact{min-height:28px;padding:0 9px;font-size:10.8px;border-color:var(--gtb-line);}
.gtb-btn-ghost,.gtb-btn-quiet{border-color:transparent;background:transparent;color:var(--gtb-muted);}
.gtb-btn-ghost:hover:not(:disabled),.gtb-btn-quiet:hover:not(:disabled){border-color:var(--gtb-line);background:var(--gtb-surface-soft);transform:none;color:var(--dsw-alias-label-primary);}
.gtb-entity-side{min-width:0;display:flex;flex-direction:column;align-items:flex-end;gap:8px;}
.gtb-modal-backdrop{position:absolute;inset:0;z-index:40;display:grid;place-items:center;padding:24px;background:color-mix(in srgb,var(--gtb-ink) 38%,transparent);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);animation:gtb-fade-in .18s var(--gtb-ease) both;}
.gtb-skill-modal{width:min(940px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--gtb-line-strong);border-radius:22px;background:var(--gtb-surface-strong);box-shadow:0 34px 90px -32px color-mix(in srgb,var(--gtb-ink) 72%,transparent),inset 0 1px 0 var(--gtb-sheen);animation:gtb-modal-in .24s var(--gtb-ease) both;}
.gtb-modal-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:19px 21px 17px;border-bottom:1px solid var(--gtb-line);background:linear-gradient(180deg,var(--gtb-surface-soft),color-mix(in srgb,var(--gtb-surface-soft) 38%,transparent));}
.gtb-modal-identity{min-width:0;display:flex;align-items:flex-start;gap:12px;}
.gtb-modal-mark{width:42px;height:42px;flex:none;display:grid;place-items:center;border-radius:13px;color:var(--gtb-accent);background:var(--gtb-accent-wash);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 20%,transparent);}
.gtb-modal-kicker{display:block;color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:9.5px;font-weight:680;letter-spacing:.1em;}
.gtb-modal-head h2{margin:3px 0 0;font-size:23px;font-weight:720;line-height:1.2;letter-spacing:-.03em;overflow-wrap:anywhere;}
.gtb-modal-tags{min-width:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:7px;}
.gtb-modal-close{width:36px;height:36px;flex:none;display:grid;place-items:center;padding:0;border:1px solid transparent;border-radius:10px;background:transparent;color:var(--gtb-muted);cursor:pointer;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);}
.gtb-modal-close:hover{color:var(--dsw-alias-label-primary);background:var(--gtb-surface-strong);border-color:var(--gtb-line);transform:rotate(3deg);}
.gtb-modal-body{flex:1;min-height:0;overflow-y:auto;display:grid;gap:14px;padding:18px 21px 20px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent) transparent;}
.gtb-modal-body::-webkit-scrollbar{width:8px;}
.gtb-modal-body::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);background-clip:padding-box;}
.gtb-modal-summary{min-width:0;display:flex;align-items:flex-start;justify-content:space-between;gap:18px;}
.gtb-modal-summary p{margin:0;max-width:68ch;color:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--gtb-muted));font-size:12.5px;line-height:1.65;text-wrap:pretty;}
.gtb-modal-summary p.is-empty{font-style:italic;opacity:.72;}
.gtb-modal-summary .gtb-coverage{flex:none;max-width:46%;}
.gtb-modal-section{min-width:0;padding:14px;border:1px solid var(--gtb-line);border-radius:14px;background:var(--gtb-surface-soft);}
.gtb-modal-section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;margin-bottom:10px;}
.gtb-modal-section-head>div{min-width:0;}
.gtb-modal-section-head span{display:block;color:var(--gtb-muted);font-size:9.5px;font-weight:660;letter-spacing:.055em;}
.gtb-modal-section-head strong{display:block;margin-top:2px;font-size:12px;font-weight:680;}
.gtb-modal-section-head small{max-width:48ch;color:var(--gtb-muted);font-size:10px;line-height:1.5;text-align:right;}
.gtb-modal-section-head>code{min-width:0;display:flex;align-items:center;gap:6px;color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:9.8px;line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gtb-modal-section-head>code svg{flex:none;}
.gtb-modal-source .gtb-pre{margin-top:0;}
.gtb-modal-readonly{display:flex;align-items:center;gap:9px;padding:11px 13px;border:1px dashed var(--gtb-line-strong);border-radius:12px;color:var(--gtb-muted);font-size:11px;line-height:1.55;}
.gtb-modal-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 21px;border-top:1px solid var(--gtb-line);background:color-mix(in srgb,var(--gtb-surface-soft) 62%,var(--gtb-surface-strong));}
.gtb-modal-foot>span{color:var(--gtb-muted);font-size:10.5px;line-height:1.5;}
.gtb-occurrence-list{display:grid;gap:5px;}
.gtb-occurrence{min-width:0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 8px;border:1px solid var(--gtb-line);border-radius:9px;background:color-mix(in srgb,var(--gtb-surface-strong) 72%,transparent);}
.gtb-occurrence>div{min-width:0;display:flex;align-items:center;gap:8px;}
.gtb-occurrence code{min-width:0;display:flex;align-items:center;gap:6px;color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:9.8px;line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gtb-occurrence code svg{flex:none;}
.gtb-pre{max-width:100%;overflow:visible;margin:10px 0 0;padding:12px 13px;border:1px solid var(--gtb-line);border-radius:11px;background:var(--gtb-paper);color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-size:11px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;tab-size:2;}
.gtb-pre-loading{min-height:68px;display:flex;align-items:center;color:var(--gtb-muted);font-family:var(--gtb-sans);}
.gtb-mcp-list{display:grid;gap:11px;}
.gtb-mcp-card{padding:17px 18px;overflow:hidden;border:1px solid var(--gtb-line);border-radius:17px;background:var(--gtb-surface-strong);box-shadow:inset 0 1px 0 var(--gtb-sheen);}
.gtb-mcp-card::before{content:"";position:absolute;left:0;top:16px;bottom:16px;width:3px;border-radius:0 3px 3px 0;background:var(--gtb-line-strong);transition:background-color .18s var(--gtb-ease);}
.gtb-mcp-card.is-ready::before{background:var(--gtb-success);}
.gtb-mcp-card.is-error::before,.gtb-mcp-card.is-partial::before{background:var(--gtb-danger);}
.gtb-mcp-card.is-off{background:color-mix(in srgb,var(--gtb-surface-strong) 76%,var(--gtb-paper));box-shadow:none;}
.gtb-mcp-card.is-off::before{background:var(--gtb-line);}
.gtb-mcp-card:hover{border-color:var(--gtb-line-strong);box-shadow:inset 0 1px 0 var(--gtb-sheen),0 20px 36px -34px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gtb-mcp-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
.gtb-service-identity{min-width:0;display:flex;align-items:center;gap:11px;}
.gtb-title-stack{min-width:0;}
.gtb-status-orb{width:34px;height:34px;flex:none;display:grid;place-items:center;border-radius:10px;background:var(--gtb-surface-soft);color:var(--gtb-muted);box-shadow:inset 0 0 0 1px var(--gtb-line);}
.gtb-status-orb.is-ready{color:var(--gtb-success);background:color-mix(in srgb,var(--gtb-success) 10%,var(--gtb-surface-strong));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-success) 18%,transparent);}
.gtb-status-orb.is-error,.gtb-status-orb.is-partial{color:var(--gtb-danger);background:color-mix(in srgb,var(--gtb-danger) 10%,var(--gtb-surface-strong));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-danger) 18%,transparent);}
.gtb-status-orb.is-off{opacity:.62;}
.gtb-card-title{min-width:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gtb-card-title strong{font-size:14px;font-weight:690;line-height:1.4;letter-spacing:-.012em;overflow-wrap:anywhere;}
.gtb-title-stack p{margin:4px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;}
.gtb-inline-code{max-width:100%;padding:2px 6px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10px;line-height:1.4;overflow-wrap:anywhere;}
.gtb-card-actions{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;}
.gtb-mcp-facts{display:grid;grid-template-columns:repeat(3,minmax(88px,auto)) minmax(220px,1fr);align-items:center;gap:0;margin-top:13px;padding:10px 0;border-top:1px solid var(--gtb-line);border-bottom:1px solid var(--gtb-line);}
.gtb-mcp-facts>div{padding:0 15px;border-left:1px solid var(--gtb-line);}
.gtb-mcp-facts>div:first-child{padding-left:0;border-left:0;}
.gtb-mcp-facts span{display:block;color:var(--gtb-muted);font-size:9.5px;font-weight:630;letter-spacing:.035em;}
.gtb-mcp-facts strong{display:block;margin-top:2px;font-family:var(--gtb-mono);font-size:11px;font-weight:650;line-height:1.4;white-space:nowrap;}
.gtb-mcp-facts .gtb-fact-coverage{padding-right:0;}.gtb-fact-coverage .gtb-coverage-label{display:inline;letter-spacing:0;}
.gtb-command{display:flex;align-items:flex-start;gap:8px;margin-top:11px;padding:9px 10px;border:1px solid var(--gtb-line);border-radius:10px;background:var(--gtb-surface-soft);color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.3px;line-height:1.55;}
.gtb-command svg{flex:none;margin-top:2px;color:var(--gtb-accent);}
.gtb-command code{min-width:0;font:inherit;color:var(--gtb-muted);word-break:break-all;}
.gtb-multi-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-top:10px;}
.gtb-inline-error{display:flex;align-items:flex-start;gap:9px;margin-top:11px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--gtb-danger) 20%,transparent);border-radius:10px;background:color-mix(in srgb,var(--gtb-danger) 8%,transparent);}
.gtb-inline-error>svg{flex:none;margin-top:1px;color:var(--gtb-danger);}
.gtb-inline-error strong{display:block;font-size:11.5px;font-weight:660;}
.gtb-inline-error p{margin:2px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;overflow-wrap:anywhere;}
.gtb-muted-line{margin-top:10px;color:var(--gtb-muted);font-size:11.5px;}
.gtb-tool-details{margin-top:12px;padding-top:10px;border-top:1px solid var(--gtb-line);}
.gtb-details-head{display:flex;align-items:center;gap:8px;min-height:28px;color:var(--gtb-muted);font-size:11.5px;font-weight:610;}
.gtb-details-head>span:last-child{margin-left:auto;font-size:9.8px;font-weight:560;}
.gtb-details-label{color:var(--dsw-alias-label-primary);}
.gtb-details-count{min-width:21px;height:19px;display:inline-grid;place-items:center;padding:0 5px;border-radius:6px;background:var(--gtb-accent-wash);color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-variant-numeric:tabular-nums;}
.gtb-tools{margin:8px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:6px;}
.gtb-tool{min-width:0;padding:9px 10px;border:1px solid var(--gtb-line);border-radius:10px;background:color-mix(in srgb,var(--gtb-surface-soft) 68%,transparent);}
.gtb-tool-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gtb-tools code{font-family:var(--gtb-mono);font-size:11px;font-weight:630;line-height:1.45;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
.gtb-tool p{margin:4px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;text-wrap:pretty;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;}
.gtb-tool .gtb-badge{min-height:19px;padding:1px 6px;font-size:9.5px;}
.gtb-note{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-left:2px solid var(--gtb-accent);border-radius:0 10px 10px 0;background:linear-gradient(90deg,var(--gtb-accent-wash),transparent);color:var(--gtb-muted);font-size:11.5px;line-height:1.6;text-wrap:pretty;}
.gtb-note strong{flex:none;color:var(--dsw-alias-label-primary);font-weight:670;}
.gtb-empty{min-height:300px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:34px 18px;text-align:center;color:var(--gtb-muted);}
.gtb-empty-icon{width:50px;height:50px;display:grid;place-items:center;border-radius:16px;background:var(--gtb-accent-wash);color:var(--gtb-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 16%,transparent);}
.gtb-empty strong{display:block;margin-top:13px;color:var(--dsw-alias-label-primary);font-size:15px;font-weight:680;letter-spacing:-.012em;}
.gtb-empty p{margin:6px 0 0;max-width:48ch;font-size:12px;line-height:1.65;text-wrap:pretty;}
.gtb-empty .gtb-btn{margin-top:14px;}
.gtb-loading{display:grid;gap:9px;}
.gtb-skeleton{display:grid;grid-template-columns:32px minmax(0,1fr) 120px;align-items:center;gap:12px;padding:15px 16px;border:1px solid var(--gtb-line);border-radius:14px;background:var(--gtb-surface-strong);}
.gtb-skeleton>div{min-width:0;}
.gtb-skeleton-orb,.gtb-skeleton-line{display:block;background:linear-gradient(100deg,color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--gtb-surface-soft)),color-mix(in srgb,var(--dsw-alias-label-primary) 10%,var(--gtb-surface-soft)),color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--gtb-surface-soft)));background-size:220% 100%;animation:gtb-shimmer 1.35s var(--gtb-ease) infinite;}
.gtb-skeleton-orb{width:32px;height:32px;border-radius:10px;}
.gtb-skeleton-line{height:10px;width:100%;margin-top:8px;border-radius:99px;}
.gtb-skeleton-line.is-short{width:34%;height:12px;margin-top:0;}
.gtb-skeleton-line.is-tiny{width:100%;height:8px;margin-top:0;}
.gtb-skeleton-line.is-mid{width:72%;}
.gtb-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}
@keyframes gtb-enter{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}
@keyframes gtb-fade-in{from{opacity:0;}to{opacity:1;}}
@keyframes gtb-modal-in{from{opacity:0;transform:translateY(10px) scale(.985);}to{opacity:1;transform:translateY(0) scale(1);}}
@keyframes gtb-toast-in{from{opacity:0;transform:translateY(-6px);}to{opacity:1;transform:translateY(0);}}
@keyframes gtb-spin{to{transform:rotate(360deg);}}
@keyframes gtb-shimmer{from{background-position:180% 0;}to{background-position:-40% 0;}}
@keyframes gtb-scan{0%{transform:translateX(-100%);}100%{transform:translateX(100%);}}
@keyframes gtb-pulse{0%,100%{opacity:.42;}50%{opacity:1;}}
@container gaea-toolbox (max-width:1220px){
  .gtb-topbar{flex-wrap:wrap;align-items:flex-start;gap:16px;}
  .gtb-header-side{width:100%;justify-content:space-between;gap:16px;}
  .gtb-summary{flex:1;grid-template-columns:repeat(4,minmax(0,1fr));}
  .gtb-metric:first-child{padding-left:0;}
  .gtb-mcp-facts{grid-template-columns:repeat(3,minmax(88px,1fr));}
  .gtb-fact-coverage{grid-column:1/-1;margin-top:9px;padding:9px 0 0!important;border-left:0!important;border-top:1px solid var(--gtb-line);}
  .gtb-fact-coverage .gtb-coverage{justify-content:flex-start;}
}
@container gaea-toolbox (max-width:980px){
  .gtb-shell{padding:18px 18px;gap:12px;}
  .gtb-workspace-bar{flex-wrap:wrap;align-items:stretch;gap:9px;padding:10px;}
  .gtb-nav{width:100%;}
  .gtb-nav-item{flex:1;}
  .gtb-filter{width:100%;max-width:none;}
  .gtb-canvas{padding:18px 18px 22px;}
  .gtb-canvas-head{align-items:flex-start;}
  .gtb-merge-note{max-width:340px;}
  .gtb-entity{grid-template-columns:minmax(0,1fr);gap:9px;}
  .gtb-entity-side{align-items:flex-start;flex-direction:row;justify-content:space-between;}
  .gtb-coverage{justify-content:flex-start;}
}
@container gaea-toolbox (max-width:740px){
  .gtb-mark{width:48px;height:48px;border-radius:15px;}
  .gtb-id-text h1{font-size:32px;}
  .gtb-header-side{gap:10px;}
  .gtb-metric{padding:2px 10px;}
  .gtb-metric strong{font-size:23px;}
  .gtb-metric>small{white-space:normal;}
  .gtb-canvas-head{flex-direction:column;gap:11px;}
  .gtb-merge-note{max-width:none;width:100%;}
  .gtb-control-bar{align-items:stretch;flex-direction:column;}
  .gtb-board-flat{width:100%;justify-content:flex-start;}
  .gtb-modal-backdrop{padding:12px;}
  .gtb-skill-modal{border-radius:18px;}
  .gtb-modal-head,.gtb-modal-body,.gtb-modal-foot{padding-left:15px;padding-right:15px;}
  .gtb-modal-summary{flex-direction:column;gap:10px;}
  .gtb-modal-summary .gtb-coverage{max-width:none;justify-content:flex-start;}
  .gtb-modal-section-head{align-items:flex-start;flex-direction:column;gap:4px;}
  .gtb-modal-section-head small{text-align:left;}
  .gtb-modal-section-head>code{width:100%;white-space:normal;overflow-wrap:anywhere;}
  .gtb-mcp-head{flex-wrap:wrap;}
  .gtb-card-actions{margin-left:auto;}
  .gtb-mcp-facts{grid-template-columns:repeat(2,minmax(90px,1fr));row-gap:9px;}
  .gtb-mcp-facts>div:nth-child(3){padding-left:0;border-left:0;}
  .gtb-tools{grid-template-columns:1fr;}
}
@container gaea-toolbox (max-width:540px){
  .gtb-shell{padding:13px 10px 12px;gap:10px;}
  .gtb-topbar{gap:13px;}
  .gtb-identity{align-items:flex-start;gap:10px;}
  .gtb-mark{width:44px;height:44px;border-radius:14px;}
  .gtb-id-text h1{font-size:29px;}
  .gtb-id-text p{font-size:12px;}
  .gtb-header-side{flex-direction:column-reverse;align-items:stretch;}
  .gtb-refresh{align-self:flex-end;min-height:40px;}
  .gtb-summary{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:12px;}
  .gtb-metric{padding:1px 12px;}
  .gtb-metric:nth-child(odd){padding-left:0;border-left:0;}
  .gtb-metric:nth-child(even){padding-right:0;}
  .gtb-notice{top:12px;right:10px;left:10px;max-width:none;}
  .gtb-error{align-items:flex-start;flex-wrap:wrap;}
  .gtb-error .gtb-btn{margin-left:26px;}
  .gtb-workspace{border-radius:17px;}
  .gtb-workspace-bar{padding:9px;}
  .gtb-nav{gap:2px;padding:3px;border-radius:12px;}
  .gtb-nav-item{min-height:44px;padding:0 7px;gap:5px;font-size:11px;}
  .gtb-nav-icon{width:17px;height:17px;}
  .gtb-filter{min-height:44px;}
  .gtb-filter-label{display:none;}
  .gtb-canvas{padding:16px 12px 20px;}
  .gtb-heading h2{font-size:22px;}
  .gtb-result-meta>span:last-child{display:none;}
  .gtb-status-filter{width:100%;}
  .gtb-status-filter button{flex:1;justify-content:center;min-height:38px;padding:0 8px;}
  .gtb-board-flat button{min-height:36px;}
  .gtb-index-head{align-items:flex-start;}
  .gtb-entity{padding:13px;}
  .gtb-entity-main p{margin-left:0;}
  .gtb-entity-side{align-items:flex-start;flex-direction:column;}
  .gtb-btn,.gtb-refresh{min-height:40px;}
  .gtb-btn-compact{min-height:36px;}
  .gtb-modal-backdrop{padding:6px;}
  .gtb-skill-modal{border-radius:15px;}
  .gtb-modal-head{padding-top:14px;padding-bottom:13px;}
  .gtb-modal-head h2{font-size:20px;}
  .gtb-modal-mark{width:36px;height:36px;border-radius:11px;}
  .gtb-modal-body{padding-top:14px;padding-bottom:15px;}
  .gtb-modal-section{padding:11px;}
  .gtb-modal-foot{align-items:stretch;flex-direction:column;gap:8px;}
  .gtb-occurrence{align-items:flex-start;flex-direction:column;}
  .gtb-occurrence>div{align-items:flex-start;flex-wrap:wrap;}
  .gtb-occurrence code{width:100%;white-space:normal;overflow-wrap:anywhere;}
  .gtb-mcp-card{padding:14px 13px;border-radius:15px;}
  .gtb-mcp-head{gap:10px;}
  .gtb-card-actions{width:100%;justify-content:flex-start;margin-left:0;}
  .gtb-mcp-facts{padding:10px 0;}
  .gtb-mcp-facts>div{padding:0 10px;}
  .gtb-note{flex-direction:column;gap:3px;}
  .gtb-empty{min-height:250px;padding:28px 12px;}
  .gtb-skeleton{grid-template-columns:32px minmax(0,1fr);}
  .gtb-skeleton> .gtb-skeleton-line{display:none;}
}
@container gaea-toolbox (max-width:410px){
  .gtb-nav-count{display:none;}
  .gtb-nav-item{padding:0 5px;}
  .gtb-status-filter button small{display:none;}
  .gtb-index-head p{font-size:10.3px;}
}
@media (prefers-reduced-motion:reduce){
  .gtb-root *,.gtb-root *::before,.gtb-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}
/* \u624B\u673A\u6863\uFF082026-12-19 \u771F\u673A\uFF09\uFF1Ahero+\u7EDF\u8BA1\u5757\u5403\u6389 ~440px \u56FA\u5B9A\u9AD8\u5EA6\uFF0C\u5185\u6EDA\u7A97\u53EA\u5269 ~348px\u3002
   \u538B\u6241 hero \u5E76\u628A\u6EDA\u52A8\u6743\u4EA4\u8FD8\u6574\u9875\uFF08root \u63A5\u7BA1\u6EDA\u52A8\uFF0C\u5D4C\u5957\u5C0F\u7A97\u53D6\u6D88\uFF0Chero \u968F\u5185\u5BB9\u6EDA\u8D70\uFF09\u3002 */
/* root \u662F\u5BB9\u5668\u672C\u8EAB\u2014\u2014\u5BB9\u5668\u67E5\u8BE2\u89C4\u5219\u4E0D\u4F5C\u7528\u4E8E\u5BB9\u5668\u5143\u7D20\uFF0C\u6EDA\u52A8\u6743\u79FB\u4EA4\u5FC5\u987B\u8D70\u666E\u901A\u5A92\u4F53\u67E5\u8BE2 */
@media (max-width:700px){
  .gtb-root{overflow-y:auto;}
  /* root \u63A5\u7BA1\u6EDA\u52A8\u540E\uFF0Cabsolute \u7684\u5F39\u5C42\u906E\u7F69\u8D34\u5728\u5185\u5BB9\u539F\u70B9\u3001\u6EDA\u8D70\u5C31\u770B\u4E0D\u89C1\u2014\u2014fixed \u56DE\u89C6\u53E3\uFF082026-12-31 \u5BA1\u8BA1\uFF09 */
  .gtb-modal-backdrop{position:fixed;}
}
@container gaea-toolbox (max-width:700px){
  .gtb-shell{height:auto;min-height:100%;padding:8px 12px 16px;gap:10px;}
  /* \u5934\u90E8\u6536\u6210\u4E00\u884C\uFF1A\u6807\u8BC6 + \u5237\u65B0\u56FE\u6807\u94AE\uFF0C\u7EDF\u8BA1\u53E6\u8D77\u4E00\u884C\uFF08\u771F\u673A\u4E0A\u6574\u884C\u5927\u6309\u94AE\u52A0\u4E24\u884C\u5934\u5360\u6389 133px\uFF09 */
  .gtb-topbar{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"identity refresh" "summary summary";align-items:center;gap:10px 12px;}
  .gtb-identity{grid-area:identity;}
  .gtb-header-side{display:contents;}
  .gtb-summary{grid-area:summary;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;}
  .gtb-refresh{grid-area:refresh;width:44px;min-width:44px;height:44px;min-height:44px;padding:0;}
  .gtb-refresh span{display:none;}
  .gtb-mark{width:40px;height:40px;border-radius:12px;}
  .gtb-kicker{display:none;}
  .gtb-id-text h1{font-size:24px;margin:2px 0;}
  .gtb-id-text p{display:none;}
  .gtb-metric strong{font-size:17px;margin-top:2px;}
  .gtb-metric span{font-size:9.5px;}
  .gtb-metric > small{display:none;}
  /* \u9875\u7B7E\u5438\u9876\uFF1A\u5207\u9875\u7B7E\u4E0D\u5FC5\u6EDA\u56DE\u9876\u90E8\uFF1B\u641C\u7D22\u968F\u5185\u5BB9\u6EDA\u8D70 */
  .gtb-workspace{flex:none;overflow:visible;border-radius:14px;}
  .gtb-workspace-bar{display:contents;}
  .gtb-nav{position:sticky;top:0;z-index:6;margin:0 -12px;padding:8px 12px;border-radius:0;background:color-mix(in srgb,var(--gtb-surface-strong) 92%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:inset 0 -1px 0 var(--gtb-line);}
  .gtb-filter{margin:10px 12px 0;max-width:none;}
  .gtb-canvas{overflow:visible;padding:12px 12px 18px;}
  /* \u753B\u5E03\u5934\u7684\u7709\u6807\u3001\u53E3\u53F7\u4E0E\u5408\u5E76\u63D0\u793A\u6536\u8D77\uFF1A\u7B5B\u9009\u884C\u76F4\u63A5\u63A5\u5728\u641C\u7D22\u540E\u9762 */
  .gtb-eyebrow,.gtb-heading p,.gtb-merge-note{display:none;}
  .gtb-canvas-head{margin-bottom:10px;}
  .gtb-heading h2{font-size:18px;}
}
`;
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 8.5h16v10H4Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8.5 8.5V6.2h7v2.3M9.5 13h5" })
  ] });
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, ToolboxPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 52, label: "\u5DE5\u5177\u7BB1" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_TOOLBOX_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
