import { Router, type RequestHandler } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "./db.js";

export const authRouter = Router();

authRouter.post("/auth/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ error: "email and password are required" });
    return;
  }
  const staff = await prisma.staff.findUnique({ where: { email } });
  if (!staff || !(await bcrypt.compare(password, staff.passwordHash))) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  const token = jwt.sign(
    { staffId: staff.id, companyId: staff.companyId },
    process.env.JWT_SECRET!,
    { expiresIn: "8h" },
  );
  res.json({ token });
});

export const requireAuth: RequestHandler = (req, res, next) => {
  const token = req.headers.authorization?.replace("Bearer ", "");
  try {
    const user = jwt.verify(token ?? "", process.env.JWT_SECRET!) as {
      staffId: string;
      companyId: string;
    };
    res.locals.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Please log in" });
  }
};