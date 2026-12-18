/** Keep existing aosmm.settings.v1 persistence; publish only explicitly saved values. */
import { create } from "zustand";
import { loadSettings, saveSettings } from "../utils/settingsStorage";
import { announce } from "../utils/localSync";
const useSettingsStore = create(set => ({
    ...loadSettings(),
    reload: () => set(loadSettings()),
    save: values => {
        const saved = saveSettings(values);
        set({ values: saved, error: "" });
        announce("settings");
        return saved;
    },
}));
export default useSettingsStore;
