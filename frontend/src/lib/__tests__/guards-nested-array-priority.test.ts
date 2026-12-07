import { hasItemsArray, isApiErrorShape } from "../guards";

type TaskPriority = "low" | "medium" | "high" | "critical";

interface SprintTask {
  code: string;
  priority: TaskPriority;
  dueDate: string;
}

interface SprintBoardItem {
  id: number;
  tasks: SprintTask[];
}

const isTaskPriority = (value: unknown): value is TaskPriority =>
  value === "low" ||
  value === "medium" ||
  value === "high" ||
  value === "critical";

const isIsoDateString = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

const isSprintTask = (value: unknown): value is SprintTask => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as {
    code?: unknown;
    priority?: unknown;
    dueDate?: unknown;
  };
  return (
    typeof candidate.code === "string" &&
    candidate.code.trim().length > 0 &&
    isTaskPriority(candidate.priority) &&
    isIsoDateString(candidate.dueDate)
  );
};

const isSprintBoardItem = (value: unknown): value is SprintBoardItem => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; tasks?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.tasks) &&
    candidate.tasks.every(isSprintTask)
  );
};

const validBoardsPayload: unknown = {
  items: [
    {
      id: 1,
      tasks: [
        { code: "EC-101", priority: "critical", dueDate: "2026-12-10" },
        { code: "EC-102", priority: "low", dueDate: "2026-12-15T18:00:00Z" },
      ],
    },
    { id: 2, tasks: [] },
  ],
};

const invalidPriorityTaskPayload: unknown = {
  items: [
    {
      id: 1,
      tasks: [{ code: "EC-103", priority: "urgent", dueDate: "2026-12-12" }],
    },
  ],
};

if (!hasItemsArray(validBoardsPayload, isSprintBoardItem)) {
  throw new Error("Expected valid sprint tasks with valid priority and dueDate to pass hasItemsArray");
}

if (hasItemsArray(invalidPriorityTaskPayload, isSprintBoardItem)) {
  throw new Error("Expected invalid task priority to fail isSprintBoardItem");
}

if (isApiErrorShape({ tasks: [{ code: "EC-101", priority: "high", dueDate: "2026-12-10" }] })) {
  throw new Error("Expected tasks payload without message string to fail isApiErrorShape");
}
