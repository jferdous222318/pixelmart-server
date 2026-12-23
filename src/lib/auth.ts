import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { ObjectId } from "mongodb";
import { client, db } from "../config/db.js";
import { env } from "../config/env.js";

const strongPassword = /^(?=.*[a-z])(?=.*[A-Z]).{6,}$/;

export const auth = betterAuth({
  database: mongodbAdapter(db, { client }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.CLIENT_URL],
  emailAndPassword: { enabled: true, minPasswordLength: 6 },
  socialProviders:
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : {},
  user: {
    additionalFields: {
      // input: false means users can never set these themselves
      role: { type: "string", defaultValue: "buyer", input: false },
      status: { type: "string", defaultValue: "active", input: false },
      phone: { type: "string", required: false },
      bio: { type: "string", required: false },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const password =
        ctx.path === "/sign-up/email" ? ctx.body?.password
        : ctx.path === "/change-password" ? ctx.body?.newPassword
        : undefined;

      if (password !== undefined && !strongPassword.test(password)) {
        throw new APIError("BAD_REQUEST", {
          message: "Password needs 6+ characters, one uppercase and one lowercase letter",
        });
      }

      // Blocked users cannot change their account
      if (ctx.path === "/update-user" || ctx.path === "/change-password") {
        const session = await getSessionFromCtx(ctx);
        if (session?.user.status === "blocked") {
          throw new APIError("FORBIDDEN", { message: "Your account is blocked" });
        }
      }
    }),
  },
  databaseHooks: {
    session: {
      create: {
        // Blocked users cannot log in (email or Google)
        before: async (session) => {
          const user = await db
            .collection("user")
            .findOne({ _id: new ObjectId(session.userId) });
          if (user?.status === "blocked") {
            throw new APIError("FORBIDDEN", { message: "Your account is blocked" });
          }
        },
      },
    },
  },
});