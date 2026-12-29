import { validate } from "@/lib/validation";
import { and, eq } from "drizzle-orm";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getDb } from "@/db";
import { workspaceStates } from "@/db/schema";
import { createSeedState, type FornadaState } from "@/lib/fornada";

const WORKSPACE_ID = "fornada";

async function currentUser() {
  const user = await getChatGPTUser();
  if (user) return user;
  if (process.env.NODE_ENV !== "production") {
    return {
      userId: "local-preview",
      email: "seedy@sites.test",
      displayName: "Pessoa de teste",
      fullName: "Pessoa de teste",
    };
  }
  return null;
}

export async function GET() {
  const user = await currentUser();
  if (!user)
    return Response.json(
      { error: "Entre com o ChatGPT para acessar a Fornada." },
      { status: 401 },
    );

  try {
    const db = getDb();
    let [row] = await db
      .select()
      .from(workspaceStates)
      .where(eq(workspaceStates.id, WORKSPACE_ID))
      .limit(1);
    if (!row) {
      const [created] = await db
        .insert(workspaceStates)
        .values({
          id: WORKSPACE_ID,
          data: JSON.stringify(createSeedState()),
          updatedBy: user.email,
        })
        .returning();
      row = created;
    }
    return Response.json(
      {
        state: JSON.parse(row.data) as FornadaState,
        version: row.version,
        updatedAt: row.updatedAt,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Failed to load Fornada state", error);
    return Response.json(
      { error: "Não foi possível carregar os dados agora. Tente novamente." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const user = await currentUser();
  if (!user)
    return Response.json(
      { error: "Entre com o ChatGPT para salvar alterações." },
      { status: 401 },
    );

  try {
    const payload = (await request.json().catch(() => null)) as {
      state?: unknown;
      version?: number;
    } | null;
    const data = validate(payload?.state);
    if (!payload || !data || !Number.isSafeInteger(payload.version)) {
      return Response.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const serialized = JSON.stringify(data);
    if (new TextEncoder().encode(serialized).length > 900_000)
      return Response.json(
        { error: "O arquivo de dados ficou grande demais." },
        { status: 413 },
      );

    const db = getDb();
    const [current] = await db
      .select()
      .from(workspaceStates)
      .where(eq(workspaceStates.id, WORKSPACE_ID))
      .limit(1);
    if (!current)
      return Response.json(
        { error: "Recarregue a página antes de salvar." },
        { status: 409 },
      );
    if (payload.version !== current.version) {
      return Response.json(
        {
          error:
            "Os dados foram alterados em outro dispositivo. Recarregue para ver a versão mais recente.",
          conflict: true,
        },
        { status: 409 },
      );
    }

    const nextVersion = current.version + 1;
    const updatedAt = new Date().toISOString();
    const result = await db
      .update(workspaceStates)
      .set({
        data: serialized,
        version: nextVersion,
        updatedAt,
        updatedBy: user.email,
      })
      .where(
        and(
          eq(workspaceStates.id, WORKSPACE_ID),
          eq(workspaceStates.version, current.version),
        ),
      )
      .returning({ version: workspaceStates.version });
    if (result.length === 0)
      return Response.json(
        { error: "Conflito ao salvar. Recarregue a página.", conflict: true },
        { status: 409 },
      );
    return Response.json({ version: nextVersion, updatedAt });
  } catch (error) {
    console.error("Failed to save Fornada state", error);
    return Response.json(
      {
        error: "Não foi possível salvar. Suas alterações continuam nesta tela.",
      },
      { status: 500 },
    );
  }
}
