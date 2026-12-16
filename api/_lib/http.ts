// Minimal request/response shapes shared by Vercel functions and the local Express server.
export interface ApiRequest {
  method?: string;
  body?: any;
  query: Record<string, string | string[] | undefined>;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): unknown;
  setHeader(name: string, value: string): unknown;
  end(): unknown;
}

export function methodNotAllowed(res: ApiResponse, allowed: string) {
  res.setHeader("Allow", allowed);
  return res.status(405).json({ error: "Method not allowed" });
}
