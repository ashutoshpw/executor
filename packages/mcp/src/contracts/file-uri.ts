export const fileResourceScheme = "executor-file://";

export const fileResourceUri = (organization: string, id: string) =>
  `${fileResourceScheme}${encodeURIComponent(organization)}/${encodeURIComponent(id)}`;
