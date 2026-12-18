/** Public identifiers are planning preferences, never verified social logins. */
import { PLATFORMS } from "../constants/platforms";
export const accountDefinitions = PLATFORMS.map(p=>({...p,platform:p.name}));
export function planningAccounts(settings) {
    return accountDefinitions.map(account => ({
        ...account,
        accountName: settings[account.id]?.trim() || "No identifier saved",
        status: settings[account.id]?.trim() ? "Configured locally" : "Not connected",
    }));
}
