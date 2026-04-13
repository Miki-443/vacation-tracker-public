import { z } from "zod";

import { toolNameSchema } from "../contracts/tools.js";
import { ToolExecutorService } from "./toolExecutorService.js";

const mcpRequestSchema = z.object({
  method: z.string().min(1),
  params: z.record(z.string(), z.unknown()).optional(),
  id: z.union([z.string(), z.number()]).optional(),
});

const toolSpec = [
  {
    name: "assistant.get_context",
    description: "Resolve context for company/channel/run.",
  },
  {
    name: "assistant.read_data",
    description: "Read company scoped rows from an allowed table.",
  },
  {
    name: "assistant.write_data",
    description: "Write (insert/update/upsert) company scoped rows.",
  },
  {
    name: "assistant.delete_data_request",
    description: "Create a delete action request that requires confirmation.",
  },
  {
    name: "assistant.delete_data_confirm",
    description: "Confirm and execute a previously requested delete action.",
  },
  {
    name: "assistant.schedule_list",
    description: "List bot schedules for a channel binding.",
  },
  {
    name: "assistant.schedule_upsert",
    description: "Create or update bot schedules.",
  },
  {
    name: "assistant.bot_invoke",
    description: "Manually trigger a bot run.",
  },
];

export class McpService {
  constructor(private readonly toolExecutorService: ToolExecutorService) {}

  async handle(rawBody: unknown): Promise<Record<string, unknown>> {
    const request = mcpRequestSchema.parse(rawBody);

    if (request.method === "tools/list") {
      return {
        id: request.id ?? null,
        result: {
          tools: toolSpec,
        },
      };
    }

    if (request.method !== "tools/call") {
      return {
        id: request.id ?? null,
        error: {
          code: -32601,
          message: `Unsupported MCP method '${request.method}'.`,
        },
      };
    }

    const toolName = toolNameSchema.parse(request.params?.name);
    const payload = request.params?.payload;
    const actorId = typeof request.params?.actorId === "string" ? request.params.actorId : "mcp";
    const runId = typeof request.params?.runId === "string" ? request.params.runId : null;

    switch (toolName) {
      case "assistant.read_data":
        return { id: request.id ?? null, result: await this.toolExecutorService.readData(payload, { actorId, runId }) };
      case "assistant.write_data":
        return { id: request.id ?? null, result: await this.toolExecutorService.writeData(payload, { actorId, runId }) };
      case "assistant.delete_data_request":
        return { id: request.id ?? null, result: await this.toolExecutorService.deleteDataRequest(payload) };
      case "assistant.delete_data_confirm":
        return { id: request.id ?? null, result: await this.toolExecutorService.deleteDataConfirm(payload) };
      case "assistant.get_context":
      case "assistant.schedule_list":
      case "assistant.schedule_upsert":
      case "assistant.bot_invoke":
        return {
          id: request.id ?? null,
          result: {
            ok: true,
            message: `${toolName} is registered in platform foundation and will be implemented in feature plans.`,
          },
        };
      default:
        return {
          id: request.id ?? null,
          error: {
            code: -32601,
            message: `Unknown tool '${toolName}'.`,
          },
        };
    }
  }
}

