import type { AxiosRequestConfig, AxiosResponse } from "axios";

export interface ArchiverRequest {
  url: string;
  config: AxiosRequestConfig;
}

export interface ArchiverReply {
  status?: number;
  body?: unknown;
}

export type ArchiverHandler = (request: ArchiverRequest) => ArchiverReply | Promise<ArchiverReply>;

export interface FakeArchiver {
  requests: ArchiverRequest[];
  urls(): string[];
  handle(handler: ArchiverHandler): void;
}

export function installFakeArchiver(axios: { defaults: AxiosRequestConfig }, initial?: ArchiverHandler): FakeArchiver {
  let handler: ArchiverHandler =
    initial ??
    (({ url }) => {
      throw new Error(`Unexpected archiver request ${url}`);
    });
  const requests: ArchiverRequest[] = [];

  axios.defaults.adapter = async (config): Promise<AxiosResponse> => {
    const request = { url: config.url, config };
    requests.push(request);
    const { status = 200, body } = await handler(request);
    const data = config.transformResponse && typeof body !== "string" ? JSON.stringify(body) : body;
    const response = { data, status, statusText: "", headers: {}, config };
    if (config.validateStatus && !config.validateStatus(status)) {
      throw Object.assign(new Error(`Request failed with status code ${status}`), { config, response });
    }
    return response;
  };

  return {
    requests,
    urls: () => requests.map(({ url }) => url),
    handle: (next) => {
      handler = next;
    },
  };
}
