import { Moon, Sun } from "lucide-react";
import { Button, Tooltip } from "../components/ui";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const next = theme === "light" ? "dark" : "light";
  return (
    <Tooltip content={`Switch to ${next} theme`}>
      <Button
        variant="ghost"
        iconOnly
        aria-label={`Switch to ${next} theme`}
        aria-pressed={theme === "dark"}
        onClick={toggleTheme}
      >
        {theme === "light" ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
      </Button>
    </Tooltip>
  );
}
