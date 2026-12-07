import { hasItemsArray, isApiErrorShape } from "../guards";

type MemberRole = "member" | "moderator" | "admin";

interface WorkspaceMember {
  id: number;
  profile: {
    role: MemberRole;
  };
}

const isMemberRole = (value: unknown): value is MemberRole =>
  value === "member" || value === "moderator" || value === "admin";

const isWorkspaceMember = (value: unknown): value is WorkspaceMember => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; profile?: unknown };
  if (typeof candidate.id !== "number" || !Number.isInteger(candidate.id) || candidate.id <= 0) {
    return false;
  }
  if (typeof candidate.profile !== "object" || candidate.profile === null) return false;
  const profile = candidate.profile as { role?: unknown };
  return isMemberRole(profile.role);
};

const validMembersPayload: unknown = {
  items: [
    { id: 1, profile: { role: "admin" } },
    { id: 2, profile: { role: "member" } },
  ],
};

const invalidRolePayload: unknown = {
  items: [
    { id: 1, profile: { role: "guest" } },
  ],
};

if (!hasItemsArray(validMembersPayload, isWorkspaceMember)) {
  throw new Error("Expected valid workspace members payload to pass hasItemsArray");
}

if (hasItemsArray(invalidRolePayload, isWorkspaceMember)) {
  throw new Error("Expected invalid member role to fail isWorkspaceMember");
}

if (isApiErrorShape({ profile: { role: "moderator" } })) {
  throw new Error("Expected member profile without message string to fail isApiErrorShape");
}
