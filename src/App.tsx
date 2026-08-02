import { CharacterWidget } from "./components/CharacterWidget";
import { AgentCursor } from "./components/AgentCursor";
import { useAppConfig } from "./hooks/useAppConfig";
import "./App.css";

function App() {
  const {
    showEthan,
    theme,
    size,
    isSoundsEnabled,
  } = useAppConfig();

  return (
    <main className={`container theme-${theme}`}>
      <AgentCursor />
      {showEthan && (
        <CharacterWidget
          characterName="farza"
          size={size}
          initialX={window.innerWidth / 2 - 150}
          theme={theme}
          isSoundsEnabled={isSoundsEnabled}
        />
      )}
      {/* {showLuna && (
        <CharacterWidget
          characterName="luna"
          size={size}
          initialX={window.innerWidth / 2 + 50}
          setIsSelectOpen={setIsSelectOpen}
          theme={theme}
          onThemeChange={setTheme}
          isSoundsEnabled={isSoundsEnabled}
        />
      )} */}
    </main>
  );
}

export default App;
