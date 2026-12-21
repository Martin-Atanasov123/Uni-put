import { describe, it, expect } from "vitest";
import { subscriptionOwner } from "../../../supabase/functions/deadline-reminders/owner.ts";

describe("subscriptionOwner", () => {
    it("links nothing without a signed-in user", () => {
        expect(subscriptionOwner(null, "ana@example.com")).toBeNull();
    });

    it("links the account when the email is the account's own", () => {
        expect(subscriptionOwner({ id: "u1", email: "Ana@Example.com" }, " ana@example.com ")).toBe("u1");
    });

    it("never links someone else's email to the signed-in account", () => {
        // Регресия (НОИТ, т.4): user_id идваше от тялото и можеше да е чужд.
        expect(subscriptionOwner({ id: "u1", email: "ana@example.com" }, "other@example.com")).toBeNull();
    });
});
