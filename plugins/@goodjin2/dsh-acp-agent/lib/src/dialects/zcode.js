import { randomUUID } from "node:crypto";
import { replyUsageOf } from "./usage.js";
function record(value) {
    return typeof value === "object" && value !== null ? value : {};
}
function textOf(content) {
    if (typeof content === "string")
        return content;
    const value = record(content);
    return typeof value["text"] === "string" ? value["text"] : "";
}
function nestedText(content) {
    if (!Array.isArray(content))
        return textOf(content);
    return content.map(item => {
        const entry = record(item);
        return entry["content"] === undefined ? textOf(entry) : nestedText(entry["content"]);
    }).join("");
}
function modelSelector(reply) {
    const options = record(reply)["configOptions"];
    if (!Array.isArray(options))
        return undefined;
    return options.map(record).find(option => option["id"] === "model" || option["category"] === "model");
}
const CHATTER = new Set(["available_commands_update", "usage_update", "session_info_update"]);
export const zcodeDialect = {
    id: "zcode-acp",
    capabilities: {
        cancelsTurns: true,
        acceptsImageContent: true,
        supportsSessionResume: true,
        toolFrameShape: "in_progress",
        commandVia: "tool_frame",
        toolNameMap: {
            read: "read",
            edit: "edit",
            search: "search",
            execute: "bash",
        },
    },
    foldTool(carried, update) {
        const toolCallId = typeof update["toolCallId"] === "string"
            ? update["toolCallId"]
            : typeof update["tool_call_id"] === "string"
                ? update["tool_call_id"]
                : randomUUID();
        const title = typeof update["title"] === "string" ? update["title"] : undefined;
        const kind = typeof update["kind"] === "string" ? update["kind"] : undefined;
        const name = carried?.name || title || kind || "tool";
        const rawOutput = record(update["rawOutput"]);
        const rawText = typeof rawOutput["formatted_output"] === "string" ? rawOutput["formatted_output"] : "";
        const fragment = nestedText(update["content"]) || rawText;
        return {
            callId: toolCallId,
            name,
            arguments: update["rawInput"] ?? carried?.arguments ?? {},
            title: title ?? carried?.title,
            status: typeof update["status"] === "string" ? update["status"] : carried?.status,
            output: fragment.length > 0 ? fragment : (carried?.output ?? ""),
        };
    },
    toolOutput(update) {
        const rawOutput = record(update["rawOutput"]);
        return nestedText(update["content"])
            || (typeof rawOutput["formatted_output"] === "string" ? rawOutput["formatted_output"] : "");
    },
    readModels(reply) {
        const selector = modelSelector(reply);
        const options = selector?.["options"];
        if (Array.isArray(options)) {
            return options.map(record).flatMap(option => {
                const id = option["value"];
                if (typeof id !== "string")
                    return [];
                const name = typeof option["name"] === "string" ? option["name"] : id;
                const description = typeof option["description"] === "string" ? option["description"] : undefined;
                return [{ id, name, ...(description === undefined ? {} : { description }) }];
            });
        }
        const available = record(record(reply)["models"])["availableModels"];
        if (!Array.isArray(available))
            return [];
        return available.map(record).flatMap(model => {
            const id = model["modelId"];
            if (typeof id !== "string")
                return [];
            return [{ id, name: typeof model["name"] === "string" ? model["name"] : id }];
        });
    },
    modelVia: "config_option",
    modelConfigId(reply) {
        const id = modelSelector(reply)?.["id"];
        return typeof id === "string" ? id : undefined;
    },
    readReplyUsage(result) {
        return replyUsageOf(result);
    },
    isContent(update) {
        return typeof update["sessionUpdate"] === "string" && !CHATTER.has(update["sessionUpdate"]);
    },
};
