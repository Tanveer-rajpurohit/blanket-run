// Runs inside Cognito before an account is created. Keep it free of imports: it needs no table access.
const signUpRoles = ["donor", "volunteer", "org"];

interface PreSignUpEvent {
  triggerSource?: string;
  request: { userAttributes: Record<string, string | undefined> };
  response: { autoConfirmUser?: boolean; autoVerifyEmail?: boolean };
}

/** Cognito PreSignUp trigger: refuses any role a person may not pick, and confirms everyone else. */
export async function presignup<T extends PreSignUpEvent>(event: T): Promise<T> {
  // The team creates its own accounts from AWS and adds them to the coordinator group.
  if (event.triggerSource === "PreSignUp_AdminCreateUser") return event;
  const role = event.request.userAttributes["custom:role"];
  if (!role || !signUpRoles.includes(role)) throw new Error("Choose donor, driver or place to sign up.");
  event.response.autoConfirmUser = true;
  event.response.autoVerifyEmail = true;
  return event;
}
