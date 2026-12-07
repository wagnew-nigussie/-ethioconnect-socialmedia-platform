import { hasItemsArray, isApiErrorShape } from "../guards";

type GroupRole = "owner" | "moderator" | "member";

interface GroupSeat {
  memberName: string;
  role: GroupRole;
  postsCount: number;
}

interface CommunityGroup {
  id: number;
  seats: GroupSeat[];
}

const isGroupRole = (value: unknown): value is GroupRole =>
  value === "owner" || value === "moderator" || value === "member";

const isGroupSeat = (value: unknown): value is GroupSeat => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as {
    memberName?: unknown;
    role?: unknown;
    postsCount?: unknown;
  };
  return (
    typeof candidate.memberName === "string" &&
    candidate.memberName.trim().length > 0 &&
    isGroupRole(candidate.role) &&
    typeof candidate.postsCount === "number" &&
    Number.isInteger(candidate.postsCount) &&
    candidate.postsCount >= 0
  );
};

const isCommunityGroup = (value: unknown): value is CommunityGroup => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; seats?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.seats) &&
    candidate.seats.every(isGroupSeat)
  );
};

const validGroupsPayload: unknown = {
  items: [
    {
      id: 1,
      seats: [
        { memberName: "Wagnew", role: "owner", postsCount: 12 },
        { memberName: "Selam", role: "member", postsCount: 0 },
      ],
    },
    { id: 2, seats: [] },
  ],
};

const invalidSeatRolePayload: unknown = {
  items: [
    {
      id: 1,
      seats: [{ memberName: "Wagnew", role: "guest", postsCount: 3 }],
    },
  ],
};

if (!hasItemsArray(validGroupsPayload, isCommunityGroup)) {
  throw new Error("Expected valid community groups with valid roles and post counts to pass hasItemsArray");
}

if (hasItemsArray(invalidSeatRolePayload, isCommunityGroup)) {
  throw new Error("Expected invalid seat role to fail isCommunityGroup");
}

if (isApiErrorShape({ seats: [{ memberName: "Wagnew", role: "owner", postsCount: 1 }] })) {
  throw new Error("Expected seats payload without message string to fail isApiErrorShape");
}
