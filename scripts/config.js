export const MODULE_ID = "auto-archive";
export const OLD_MODULE_ID = "foundry-auto-archive";

export const archiveLog = (message, type = "log") => console[type](`📚 [Auto-Archiv] | ${message}`);
