import { describe, expect, it } from "vitest";
import {
  MCP_GUIDE_URI,
  MCP_PROMPTS,
  buildMcpGuideMarkdown,
  buildMcpInstructions,
  buildMcpStarterPrompt,
  getMcpPrompt,
} from "../src/lib/mcp-guide";

describe("mcp-guide", () => {
  it("buildMcpInstructions includes onboarding, daily flows and scope rules", () => {
    const edit = buildMcpInstructions("edit", "https://gym.example.com/");
    expect(edit).toContain("¿A qué hora sueles ir al gimnasio o entrenar?");
    expect(edit).toContain("13:00");
    expect(edit).toContain("20:00");
    expect(edit).toContain("log_meal");
    expect(edit).toContain("Permisos de escritura activos");
    expect(edit).toContain("https://gym.example.com/cierre");
    expect(edit).toContain(MCP_GUIDE_URI);

    const read = buildMcpInstructions("read", "https://gym.example.com");
    expect(read).toContain("Permisos de solo lectura");
    expect(read).toContain("https://gym.example.com/comidas");
  });

  it("buildMcpGuideMarkdown and buildMcpStarterPrompt render clean URLs", () => {
    const guide = buildMcpGuideMarkdown("https://gym.example.com/");
    expect(guide).toContain("https://gym.example.com/api/mcp");
    expect(guide).toContain("get_health_history");
    expect(guide).toContain("workout_reminder");
    expect(guide).toContain("meal_reminder");
    expect(guide).toContain("daily_briefing");

    const starter = buildMcpStarterPrompt("https://gym.example.com/");
    expect(starter).toContain("https://gym.example.com/api/mcp");
    expect(starter).toContain("gym-planner://guide");
    expect(starter).toContain("https://gym.example.com/cierre");
  });

  it("exposes all expected MCP prompts and handles args", () => {
    const names = MCP_PROMPTS.map((p) => p.name);
    expect(names).toEqual([
      "onboarding",
      "workout_reminder",
      "meal_reminder",
      "daily_briefing",
      "weekly_review",
    ]);

    const onboarding = getMcpPrompt("onboarding", {}, "https://gym.example.com");
    expect(onboarding?.messages[0]?.content.text).toContain("gimnasio");

    const workout = getMcpPrompt("workout_reminder", { date: "2026-12-23" }, "https://gym.example.com");
    expect(workout?.messages[0]?.content.text).toContain('date="2026-12-23"');

    const meal = getMcpPrompt("meal_reminder", { mealType: "dinner" }, "https://gym.example.com");
    expect(meal?.messages[0]?.content.text).toContain("la cena");
    expect(meal?.messages[0]?.content.text).toContain('mealType="dinner"');

    const briefing = getMcpPrompt("daily_briefing", {}, "https://gym.example.com");
    expect(briefing?.messages[0]?.content.text).toContain("get_today");
    expect(briefing?.messages[0]?.content.text).toContain("get_nutrition_day");
    expect(briefing?.messages[0]?.content.text).toContain("https://gym.example.com/cierre");

    const review = getMcpPrompt("weekly_review", { weeks: 8 }, "https://gym.example.com");
    expect(review?.messages[0]?.content.text).toContain("weeks=8");

    expect(getMcpPrompt("unknown", {}, "https://gym.example.com")).toBeNull();
  });
});
