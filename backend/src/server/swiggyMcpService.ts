/**
 * Official Swiggy MCP (Model Context Protocol) Streamable HTTP Client
 * Docs: https://mcp.swiggy.com/builders/docs/index.md
 * Manifest: https://github.com/Swiggy/swiggy-mcp-server-manifest
 *
 * Authentication uses OAuth 2.1 with PKCE (`Authorization: Bearer <token>`).
 * This module never fakes live MCP responses when OAuth tokens are absent.
 */

export type SwiggyMcpVertical = 'food' | 'dineout';

export interface SwiggyMcpStatus {
  food: {
    endpoint: string;
    configured: boolean;
  };
  dineout: {
    endpoint: string;
    configured: boolean;
  };
  authType: 'OAUTH_2_1_PKCE';
  docsUrl: string;
  oauthDiscoveryUrl: string;
  clientConfigured: boolean;
}

const DEFAULT_FOOD_URL = 'https://mcp.swiggy.com/food';
const DEFAULT_DINEOUT_URL = 'https://mcp.swiggy.com/dineout';

function getEndpoint(vertical: SwiggyMcpVertical): string {
  if (vertical === 'food') {
    return (process.env.SWIGGY_MCP_FOOD_URL || DEFAULT_FOOD_URL).trim();
  }
  return (process.env.SWIGGY_MCP_DINEOUT_URL || DEFAULT_DINEOUT_URL).trim();
}

function getToken(vertical: SwiggyMcpVertical): string {
  if (vertical === 'food') {
    return (process.env.SWIGGY_MCP_FOOD_TOKEN || '').trim();
  }
  return (process.env.SWIGGY_MCP_DINEOUT_TOKEN || '').trim();
}

export function getSwiggyMcpStatus(): SwiggyMcpStatus {
  return {
    food: {
      endpoint: getEndpoint('food'),
      configured: Boolean(getToken('food')),
    },
    dineout: {
      endpoint: getEndpoint('dineout'),
      configured: Boolean(getToken('dineout')),
    },
    authType: 'OAUTH_2_1_PKCE',
    docsUrl: 'https://mcp.swiggy.com/builders/docs/index.md',
    oauthDiscoveryUrl: 'https://mcp.swiggy.com/.well-known/oauth-authorization-server',
    clientConfigured: Boolean(process.env.SWIGGY_MCP_CLIENT_ID?.trim()),
  };
}

async function sendMcpJsonRpc(
  vertical: SwiggyMcpVertical,
  method: string,
  params: Record<string, unknown> = {},
  overrideToken?: string
): Promise<{ ok: boolean; configured: boolean; data?: unknown; error?: string }> {
  const token = (overrideToken || getToken(vertical)).trim();
  const endpoint = getEndpoint(vertical);

  if (!token) {
    return {
      ok: false,
      configured: false,
      error: `Swiggy ${vertical === 'food' ? 'Food' : 'Dineout'} MCP OAuth token is not configured. Connect via Swiggy Builders Club OAuth 2.1 PKCE (${endpoint}).`,
    };
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `swiggy-student-${Date.now()}`,
        method,
        params,
      }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok) {
      const text = await response.text();
      return {
        ok: false,
        configured: true,
        error: `Swiggy MCP HTTP ${response.status}: ${text.slice(0, 240)}`,
      };
    }

    if (contentType.includes('application/json')) {
      const json = (await response.json()) as { result?: unknown; error?: { message?: string } };
      if (json.error) {
        return {
          ok: false,
          configured: true,
          error: json.error.message || 'Swiggy MCP tool returned an error.',
        };
      }
      return { ok: true, configured: true, data: json.result };
    }

    const rawText = await response.text();
    return { ok: true, configured: true, data: rawText };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Unable to reach Swiggy MCP endpoint.',
    };
  }
}

export async function listSwiggyMcpTools(vertical: SwiggyMcpVertical, overrideToken?: string) {
  return sendMcpJsonRpc(vertical, 'tools/list', {}, overrideToken);
}

export async function callSwiggyMcpTool(
  vertical: SwiggyMcpVertical,
  toolName: string,
  args: Record<string, unknown>,
  overrideToken?: string
) {
  if (!toolName || typeof toolName !== 'string') {
    return { ok: false, configured: Boolean(getToken(vertical)), error: 'Tool name is required.' };
  }
  return sendMcpJsonRpc(
    vertical,
    'tools/call',
    {
      name: toolName,
      arguments: args,
    },
    overrideToken
  );
}
