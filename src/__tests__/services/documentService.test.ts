import { describe, it, expect, vi, beforeEach } from "vitest";
import { listDocuments } from "../../server/services/documentService";
import { prisma } from "../../server/lib/prisma";
import type { SessionUser } from "../../server/services/authService";

// Mock the prisma singleton
vi.mock("../../server/lib/prisma", () => {
  return {
    prisma: {
      document: {
        findMany: vi.fn(),
      },
      auditLog: {
        findMany: vi.fn(),
      },
    },
  };
});

describe("Document Service - listDocuments (Role filtering)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  const authorInclude = {
    author: { select: { id: true, name: true, email: true } },
  };

  it("VIEWER only sees PUBLISHED documents", async () => {
    const viewer: SessionUser = { id: "1", name: "V", email: "v@v.com", role: "VIEWER" };
    await listDocuments(viewer);

    expect(prisma.document.findMany).toHaveBeenCalledWith({
      where: { state: "PUBLISHED" },
      orderBy: { updatedAt: "desc" },
      include: authorInclude,
    });
  });

  it("AUTHOR sees only their own documents", async () => {
    const author: SessionUser = { id: "author-123", name: "A", email: "a@a.com", role: "AUTHOR" };
    await listDocuments(author);

    expect(prisma.document.findMany).toHaveBeenCalledWith({
      where: { authorId: "author-123" },
      orderBy: { updatedAt: "desc" },
      include: authorInclude,
    });
  });

  it("ADMIN sees all documents (no where clause)", async () => {
    const admin: SessionUser = { id: "3", name: "A", email: "a@a.com", role: "ADMIN" };
    await listDocuments(admin);

    expect(prisma.document.findMany).toHaveBeenCalledWith({
      orderBy: { updatedAt: "desc" },
      include: authorInclude,
    });
  });
});
