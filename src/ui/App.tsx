import { useEffect } from 'react';
import { useDioramaStore } from '../store/useDioramaStore';
import { EditorScreen } from './EditorScreen';
import { StartScreen } from './StartScreen';

export function App() {
  const screen = useDioramaStore((s) => s.screen);
  const refreshSavedWorlds = useDioramaStore((s) => s.refreshSavedWorlds);

  useEffect(() => {
    void refreshSavedWorlds();
  }, [refreshSavedWorlds]);

  return screen === 'menu' ? <StartScreen /> : <EditorScreen />;
}
