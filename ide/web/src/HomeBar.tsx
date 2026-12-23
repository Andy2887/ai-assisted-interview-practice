import type { Theme } from './App';
import ThemeToggle from './ThemeToggle';

/** The bar above the home and start screens, aligned to the column below it. */
export default function HomeBar({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  return (
    <header className="home-bar">
      <div>
        <a className="brand" href="#/">Assessment practice</a>
        <ThemeToggle theme={theme} setTheme={setTheme} />
      </div>
    </header>
  );
}
