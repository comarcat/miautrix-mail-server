export const splitAddresses = (value: string) => value.split(/[;,\n]+/).map((part) => part.trim()).filter(Boolean);
export const isValidAddress = (value: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
