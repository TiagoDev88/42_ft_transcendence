// Mock accounts for the log in and sign up screens until Better Auth is in
// (#37 registration, #38 login). Only src/lib/api/ imports this file (D-11).
// Test values only: they exist nowhere else.

export const mockAccounts = [{ username: "maya", email: "maya@example.com", password: "password123" }];

// Pretend network time, so the loading state of the buttons can be seen.
export const MOCK_DELAY_MS = 600;
