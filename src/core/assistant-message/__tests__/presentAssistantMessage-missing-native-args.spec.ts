// node src/node_modules/vitest/vitest.mjs run core/assistant-message/__tests__/presentAssistantMessage-missing-native-args.spec.ts

import { RooCodeEventName } from "@roo-code/types"
import { afterEach, beforeEach, describe, expect, it, vi, type MockedFunction } from "vitest"

import type { RequestPolicySnapshot } from "../../prompts/tools/effective-tool-policy"
import type { ToolUse } from "../../../shared/tools"
import { DispatchState } from "../../task/dispatchState"
import type { Task } from "../../task/Task"
import { isValidToolName } from "../../tools/validateToolUse"
import { writeToFileTool } from "../../tools/WriteToFileTool"
import { presentAssistantMessage } from "../presentAssistantMessage"

vi.mock("../../task/Task")
vi.mock("../../tools/validateToolUse", () => ({
	validateToolUse: vi.fn(),
	isValidToolName: vi.fn(() => true),
}))
vi.mock("../../tools/NewTaskTool", () => ({
	newTaskTool: { handle: vi.fn() },
}))
vi.mock("../../../utils/fs", () => ({
	fileExistsAtPath: vi.fn().mockResolvedValue(false),
	createDirectoriesForFile: vi.fn().mockResolvedValue([]),
}))
vi.mock("@roo-code/telemetry", () => ({
	TelemetryService: {
		instance: {
			captureToolUsage: vi.fn(),
			captureConsecutiveMistakeError: vi.fn(),
		},
	},
}))

// The guard and writeToFileTool partial-stream boundary only need these members; the single
// double assertion below names the shape it provides, the way the other
// presentAssistantMessage specs do it.
interface GuardTask {
	taskId: string
	instanceId: string
	cwd: string
	abort: boolean
	dispatchState: DispatchState
	pendingWork: unknown
	currentStreamingContentIndex: number
	currentStreamingDidCheckpoint: boolean
	assistantMessageContent: unknown[]
	userMessageContent: unknown[]
	didCompleteReadingStream: boolean
	didRejectTool: boolean
	didAlreadyUseTool: boolean
	activeToolContexts: Map<string, unknown>
	consecutiveMistakeCount: number
	clineMessages: unknown[]
	once: MockedFunction<(...args: unknown[]) => unknown>
	off: MockedFunction<(...args: unknown[]) => unknown>
	getTaskMode: MockedFunction<() => Promise<string>>
	api: { getModel: () => { id: string; info: unknown } }
	recordToolUsage: MockedFunction<(...args: unknown[]) => void>
	recordToolError: MockedFunction<(...args: unknown[]) => void>
	toolRepetitionDetector: { check: MockedFunction<() => { action: string }> }
	providerRef: { deref: () => { getState: MockedFunction<() => Promise<unknown>> } }
	diffViewProvider: {
		editType: "create" | "modify" | undefined
		isEditing: boolean
		open: MockedFunction<(relPath: string) => Promise<void>>
		update: MockedFunction<(content: string, isFinal: boolean) => Promise<void>>
		revertChanges: MockedFunction<() => Promise<void>>
		reset: MockedFunction<() => Promise<void>>
	}
	checkpointSave: MockedFunction<(...args: unknown[]) => Promise<void>>
	say: MockedFunction<(...args: unknown[]) => Promise<void>>
	ask: MockedFunction<(...args: unknown[]) => Promise<unknown>>
	finalizePartialToolAsk: MockedFunction<(text?: string) => Promise<void>>
	pushToolResultToUserContent: MockedFunction<(block: { type: string; tool_use_id: string }) => boolean>
}

const baseSnapshot: RequestPolicySnapshot = {
	disabledTools: [],
	customModes: [],
}

interface ToolResultBlock {
	type: string
	tool_use_id: string
	content: string
	is_error?: boolean
}

function toolResultsOf(userMessageContent: unknown[]): ToolResultBlock[] {
	return userMessageContent.filter(
		(block): block is ToolResultBlock =>
			typeof block === "object" && block !== null && (block as { type?: unknown }).type === "tool_result",
	)
}

describe("presentAssistantMessage - missing nativeArgs guard", () => {
	let order: string[]
	let task: GuardTask

	beforeEach(() => {
		order = []
		vi.mocked(isValidToolName).mockReturnValue(true)

		task = {
			taskId: "guard-task",
			instanceId: "inst-1",
			cwd: "/workspace",
			abort: false,
			dispatchState: DispatchState.IDLE,
			pendingWork: null,
			currentStreamingContentIndex: 0,
			currentStreamingDidCheckpoint: false,
			assistantMessageContent: [],
			userMessageContent: [],
			didCompleteReadingStream: false,
			didRejectTool: false,
			didAlreadyUseTool: false,
			activeToolContexts: new Map(),
			consecutiveMistakeCount: 0,
			clineMessages: [],
			once: vi.fn(),
			off: vi.fn().mockImplementation(() => {
				order.push("off")
			}),
			getTaskMode: vi.fn().mockResolvedValue("code"),
			api: { getModel: () => ({ id: "test-model", info: {} }) },
			recordToolUsage: vi.fn(),
			recordToolError: vi.fn(),
			toolRepetitionDetector: { check: vi.fn().mockReturnValue({ action: "allow" }) },
			providerRef: { deref: () => ({ getState: vi.fn().mockResolvedValue({ mode: "code" }) }) },
			diffViewProvider: {
				editType: undefined,
				isEditing: false,
				open: vi.fn().mockResolvedValue(undefined),
				update: vi.fn().mockResolvedValue(undefined),
				revertChanges: vi.fn().mockImplementation(async () => {
					order.push("revert")
				}),
				reset: vi.fn().mockImplementation(async () => {
					order.push("reset")
				}),
			},
			checkpointSave: vi.fn().mockResolvedValue(undefined),
			say: vi.fn().mockResolvedValue(undefined),
			ask: vi.fn().mockResolvedValue({ response: "yesButtonClicked" }),
			finalizePartialToolAsk: vi.fn().mockImplementation(async () => {
				order.push("finalize")
			}),
			pushToolResultToUserContent: vi.fn().mockImplementation((block) => {
				task.userMessageContent.push(block)
				order.push("result")
				return true
			}),
		}
	})

	afterEach(() => {
		writeToFileTool["taskPartialStreamState"].clear()
		vi.restoreAllMocks()
	})

	function toolUseBlock(name: string, partial: boolean, nativeArgs?: unknown): void {
		task.assistantMessageContent = [
			{
				type: "tool_use",
				id: "call_1",
				name,
				params: {},
				partial,
				nativeArgs,
			},
		]
	}

	async function seedRetainedStreamError(error: Error): Promise<void> {
		task.diffViewProvider.open.mockRejectedValueOnce(error)
		const partialBlock: ToolUse<"write_to_file"> = {
			type: "tool_use",
			name: "write_to_file",
			params: { path: "notes.txt", content: "draft" },
			partial: true,
		}
		// First delta stabilizes the path; second delta opens the diff view and retains the error.
		await writeToFileTool.handlePartial(task as unknown as Task, partialBlock)
		await writeToFileTool.handlePartial(task as unknown as Task, partialBlock)
		order = []
		task.off.mockClear()
		task.diffViewProvider.revertChanges.mockClear()
		task.diffViewProvider.reset.mockClear()
		task.finalizePartialToolAsk.mockClear()
	}

	it("tears the write down after one tool_result, then finalizes the ask", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
		const handleSpy = vi.spyOn(writeToFileTool, "handle").mockResolvedValue(undefined)
		const clearTaskStateSpy = vi.spyOn(writeToFileTool, "clearTaskState")
		const teardownSpy = vi.spyOn(writeToFileTool, "teardownAfterInvalidToolCall")
		const streamError = new Error("EACCES: read-only path")
		await seedRetainedStreamError(streamError)
		const registeredListener = task.once.mock.calls.find(([event]) => event === RooCodeEventName.TaskAborted)?.[1]
		expect(registeredListener).toBeTypeOf("function")
		expect(writeToFileTool.getRetainedStreamError(task as unknown as Task)).toBe(streamError)
		toolUseBlock("write_to_file", false)

		await presentAssistantMessage(task as unknown as Task, baseSnapshot)

		const results = toolResultsOf(task.userMessageContent)
		expect(results).toHaveLength(1)
		expect(results[0].is_error).toBe(true)
		// The retained filesystem error is what the user can act on, and the guard note
		// stays with it so the invalid call is still visible.
		expect(results[0].content).toContain("EACCES: read-only path")
		expect(results[0].content).toContain("missing nativeArgs")
		// Real teardown ran after the result was emitted and released the retained state.
		expect(teardownSpy).toHaveBeenCalledTimes(1)
		expect(order).toEqual(["result", "revert", "off", "reset", "finalize"])
		expect(task.off).toHaveBeenCalledWith(RooCodeEventName.TaskAborted, registeredListener)
		expect(writeToFileTool.getRetainedStreamError(task as unknown as Task)).toBeUndefined()
		expect(clearTaskStateSpy).not.toHaveBeenCalled()
		expect(task.finalizePartialToolAsk).toHaveBeenCalledTimes(1)
		expect(handleSpy).not.toHaveBeenCalled()
		expect(errorSpy).toHaveBeenCalled()
	})

	it("reports the tool_result without the write teardown for another known tool", async () => {
		const teardownSpy = vi.spyOn(writeToFileTool, "teardownAfterInvalidToolCall")
		const getRetainedSpy = vi.spyOn(writeToFileTool, "getRetainedStreamError")
		toolUseBlock("read_file", false)

		await presentAssistantMessage(task as unknown as Task, baseSnapshot)

		const results = toolResultsOf(task.userMessageContent)
		expect(results).toHaveLength(1)
		expect(results[0].content).toContain("missing nativeArgs")
		expect(teardownSpy).not.toHaveBeenCalled()
		expect(getRetainedSpy).not.toHaveBeenCalled()
		expect(task.finalizePartialToolAsk).not.toHaveBeenCalled()
	})

	it("leaves a partial block to the streaming path", async () => {
		const teardownSpy = vi.spyOn(writeToFileTool, "teardownAfterInvalidToolCall")
		toolUseBlock("write_to_file", true)

		await presentAssistantMessage(task as unknown as Task, baseSnapshot)

		expect(order).not.toContain("revert")
		expect(order).not.toContain("off")
		expect(teardownSpy).not.toHaveBeenCalled()
		const results = toolResultsOf(task.userMessageContent)
		expect(results.some((block) => block.content.includes("missing nativeArgs"))).toBe(false)
	})

	it("forwards a complete write_to_file block with valid nativeArgs to handle()", async () => {
		const handleSpy = vi.spyOn(writeToFileTool, "handle").mockResolvedValue(undefined)
		const teardownSpy = vi.spyOn(writeToFileTool, "teardownAfterInvalidToolCall")
		const nativeArgs = { path: "hello.txt", content: "hello world" }
		toolUseBlock("write_to_file", false, nativeArgs)

		await presentAssistantMessage(task as unknown as Task, baseSnapshot)

		expect(handleSpy).toHaveBeenCalledTimes(1)
		expect(handleSpy).toHaveBeenCalledWith(
			task,
			expect.objectContaining({
				type: "tool_use",
				id: "call_1",
				name: "write_to_file",
				partial: false,
				nativeArgs,
			}),
			expect.objectContaining({ toolCallId: "call_1" }),
		)
		expect(teardownSpy).not.toHaveBeenCalled()
		const results = toolResultsOf(task.userMessageContent)
		expect(results.some((block) => block.content.includes("missing nativeArgs"))).toBe(false)
	})

	it("finalizes the ask when the teardown itself fails", async () => {
		vi.spyOn(writeToFileTool, "teardownAfterInvalidToolCall").mockRejectedValueOnce(new Error("revert threw"))
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
		toolUseBlock("write_to_file", false)

		await presentAssistantMessage(task as unknown as Task, baseSnapshot)

		expect(order).toEqual(["result", "finalize"])
		expect(task.finalizePartialToolAsk).toHaveBeenCalledTimes(1)
		expect(errorSpy).toHaveBeenCalledWith("write_to_file teardown failed after an invalid call:", expect.any(Error))
		expect(errorSpy).not.toHaveBeenCalledWith("Error finalizing write_to_file partial ask:", expect.any(Error))
	})
})
