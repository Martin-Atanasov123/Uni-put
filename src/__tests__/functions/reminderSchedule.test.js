import { describe, it, expect } from "vitest";
import {
    daysUntil, reminderStage, reminderKey, whenLabel, pendingReminders,
} from "../../../supabase/functions/deadline-reminders/schedule.ts";

const NOW = new Date("2027-07-08T07:00:00Z");
const event = (id, deadline, university = "СУ") => ({ id, university_name: university, deadline });

describe("deadline-reminders schedule", () => {
    it("counts whole UTC days to the deadline", () => {
        expect(daysUntil("2027-07-15", NOW)).toBe(7);
        expect(daysUntil("2027-07-09", NOW)).toBe(1);
        expect(daysUntil("2027-07-08", NOW)).toBe(0);
        expect(daysUntil("2027-07-07", NOW)).toBe(-1);
    });

    it("maps days to the 7-day and 1-day stages as windows", () => {
        expect(reminderStage(8)).toBeNull();
        expect([7, 6, 3, 2].map(reminderStage)).toEqual([7, 7, 7, 7]);
        expect([1, 0].map(reminderStage)).toEqual([1, 1]);
        expect(reminderStage(-1)).toBeNull();
    });

    it("sends the 1-day reminder after the 7-day one was already sent", () => {
        // Регресия (НОИТ, т.3): след писмото 7 дни преди срока второто не тръгваше.
        const sub = { university_name: null, notified_keys: [] };
        const sevenDays = pendingReminders(sub, [event("e1", "2027-07-15")], NOW);
        expect(sevenDays.map((r) => r.key)).toEqual(["e1:7"]);

        const afterFirst = { university_name: null, notified_keys: ["e1:7"] };
        const oneDayLater = new Date("2027-07-14T07:00:00Z");
        const oneDay = pendingReminders(afterFirst, [event("e1", "2027-07-15")], oneDayLater);
        expect(oneDay.map((r) => r.key)).toEqual(["e1:1"]);
    });

    it("does not repeat a stage on the following days", () => {
        const sub = { university_name: null, notified_keys: ["e1:7"] };
        const fiveDaysBefore = new Date("2027-07-10T07:00:00Z");
        expect(pendingReminders(sub, [event("e1", "2027-07-15")], fiveDaysBefore)).toEqual([]);
    });

    it("still reminds when the daily run missed the exact day", () => {
        const sub = { university_name: null, notified_keys: [] };
        const threeDaysBefore = new Date("2027-07-12T07:00:00Z");
        expect(pendingReminders(sub, [event("e1", "2027-07-15")], threeDaysBefore).map((r) => r.stage)).toEqual([7]);
    });

    it("respects the subscription's university", () => {
        const sub = { university_name: "ТУ", notified_keys: [] };
        const events = [event("su", "2027-07-15", "СУ"), event("tu", "2027-07-15", "ТУ")];
        expect(pendingReminders(sub, events, NOW).map((r) => r.event.id)).toEqual(["tu"]);
    });

    it("builds stable keys and human labels", () => {
        expect(reminderKey("abc", 1)).toBe("abc:1");
        expect([0, 1, 5].map(whenLabel)).toEqual(["днес", "утре", "след 5 дни"]);
    });
});
