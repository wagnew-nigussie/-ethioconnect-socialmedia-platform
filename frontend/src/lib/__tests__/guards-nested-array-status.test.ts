import { hasItemsArray, isApiErrorShape } from "../guards";

type StepState = "queued" | "running" | "done";

interface PipelineStep {
  name: string;
  state: StepState;
}

interface DeploymentJob {
  id: number;
  steps: PipelineStep[];
}

const isStepState = (value: unknown): value is StepState =>
  value === "queued" || value === "running" || value === "done";

const isPipelineStep = (value: unknown): value is PipelineStep => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { name?: unknown; state?: unknown };
  return (
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    isStepState(candidate.state)
  );
};

const isDeploymentJob = (value: unknown): value is DeploymentJob => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; steps?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.steps) &&
    candidate.steps.every(isPipelineStep)
  );
};

const validJobsPayload: unknown = {
  items: [
    {
      id: 1,
      steps: [
        { name: "build", state: "done" },
        { name: "deploy", state: "running" },
      ],
    },
    { id: 2, steps: [] },
  ],
};

const invalidStepStatePayload: unknown = {
  items: [
    {
      id: 1,
      steps: [{ name: "build", state: "skipped" }],
    },
  ],
};

if (!hasItemsArray(validJobsPayload, isDeploymentJob)) {
  throw new Error("Expected valid deployment jobs with valid step states to pass hasItemsArray");
}

if (hasItemsArray(invalidStepStatePayload, isDeploymentJob)) {
  throw new Error("Expected invalid step state to fail isDeploymentJob");
}

if (isApiErrorShape({ steps: [{ name: "build", state: "queued" }] })) {
  throw new Error("Expected steps payload without message string to fail isApiErrorShape");
}
