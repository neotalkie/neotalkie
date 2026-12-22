export declare const MDNS_SERVICE_TYPE: string;
export declare const MDNS_PROTOCOL: string;

export interface DiscoveredDevice {
  name: string;
  instanceName: string;
  host: string;
  ip: string;
  port: number;
  addresses: string[];
  txt: Record<string, string>;
  wsUrl: string;
  httpUrl: string;
}

export interface DiscoveryBrowserOptions {
  type?: string;
  protocol?: string;
  onUp?: (device: DiscoveredDevice, meta: { isNew: boolean }) => void;
  onDown?: (device: DiscoveredDevice) => void;
}

export interface DiscoveryBrowser {
  readonly devices: DiscoveredDevice[];
  update(): void;
  stop(): void;
}

export interface DiscoverOptions {
  timeoutMs?: number;
  type?: string;
  protocol?: string;
  signal?: AbortSignal;
  onDevice?: (device: DiscoveredDevice) => void;
}

export declare function normalizeBonjourService(service: unknown): DiscoveredDevice | null;
export declare function createDiscoveryBrowser(options?: DiscoveryBrowserOptions): DiscoveryBrowser;
export declare function discoverDevices(options?: DiscoverOptions): Promise<DiscoveredDevice[]>;
