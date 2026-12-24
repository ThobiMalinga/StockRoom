import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";

// Unique per run, because the append-only ledger blocks cleanup
const run = Date.now();
const password = "Test-password-1";

async function createCompany(label: string) {
  const company = await prisma.company.create({ data: { name: `${label}-${run}` } });
  const site = await prisma.site.create({ data: { name: "Main", companyId: company.id } });
  const item = await prisma.itemVariant.create({
    data: { itemCode: `${label}-${run}`, name: `Item Variant ${label}`, companyId: company.id },
  });
  const staff = await prisma.staff.create({
    data: {
      email: `${label}-${run}@test.local`,
      passwordHash: await bcrypt.hash(password, 10),
      companyId: company.id,
    },
  });
  await prisma.movement.create({
    data: { companyId: company.id, itemId: item.id, siteId: site.id, quantity: 5, actorId: staff.email },
  });
  return { company, item, staff };
}

describe("company isolation", () => {
  afterAll(() => prisma.$disconnect());

  it("does not show company B's stock to a company A user", async () => {
    const a = await createCompany("A");
    const b = await createCompany("B");

    const login = await request(app)
      .post("/auth/login")
      .send({ email: a.staff.email, password });
    expect(login.status).toBe(200);

    // Ask for B's data on purpose
    const res = await request(app)
      .get(`/stock?companyId=${b.company.id}`)
      .set("Authorization", `Bearer ${login.body.token}`);

    if (res.status === 403) return; // access error is acceptable

    expect(res.status).toBe(200);
    const ids = res.body.map((row: { itemId: unknown }) => row.itemId);
    expect(ids).toContain(a.item.id); // proves the endpoint returns data
    expect(ids).not.toContain(b.item.id);
  });
});