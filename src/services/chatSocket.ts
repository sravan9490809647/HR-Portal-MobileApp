import * as signalR from '@microsoft/signalr';
import { getChatHubUrl } from '../environments/environment';
import { getApiToken } from './api';

type Listener<T = any> = (payload: T) => void;

class ChatSocketService {
  private connection: signalR.HubConnection | null = null;
  private listeners = new Map<string, Set<Listener>>();
  private state: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  private connectingPromise: Promise<void> | null = null;

  getConnectionState() {
    return this.state;
  }

  on<T = any>(event: string, listener: Listener<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener as Listener);
    return () => {
      this.listeners.get(event)?.delete(listener as Listener);
    };
  }

  private emit(event: string, payload?: any) {
    this.listeners.get(event)?.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        // Isolate listener errors
      }
    });
  }

  async connect(): Promise<void> {
    const token = getApiToken();
    if (!token) return;
    if (this.connection?.state === signalR.HubConnectionState.Connected) return;
    if (this.connectingPromise) return this.connectingPromise;

    this.state = 'connecting';
    this.emit('__state', this.state);

    if (!this.connection) {
      this.connection = new signalR.HubConnectionBuilder()
        .withUrl(getChatHubUrl(), {
          accessTokenFactory: () => getApiToken() || '',
        })
        .withAutomaticReconnect([0, 2000, 5000, 10000, 20000, 30000])
        .configureLogging(signalR.LogLevel.Warning)
        .build();

      this.registerHandlers(this.connection);
    }

    this.connectingPromise = this.connection
      .start()
      .then(() => {
        this.state = 'connected';
        this.emit('__state', this.state);
        this.emit('__connected');
      })
      .catch(() => {
        this.state = 'disconnected';
        this.emit('__state', this.state);
      })
      .finally(() => {
        this.connectingPromise = null;
      });

    return this.connectingPromise;
  }

  async disconnect(): Promise<void> {
    const conn = this.connection;
    this.connection = null;
    this.state = 'disconnected';
    this.emit('__state', this.state);
    if (conn) {
      try {
        await conn.stop();
      } catch {
        // ignore
      }
    }
  }

  async invoke(methodName: string, ...args: any[]): Promise<void> {
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      try {
        await this.connection.invoke(methodName, ...args);
      } catch {
        // ignore failed invoke
      }
    }
  }

  private registerHandlers(hub: signalR.HubConnection) {
    hub.onreconnecting(() => {
      this.state = 'connecting';
      this.emit('__state', this.state);
    });
    hub.onreconnected(() => {
      this.state = 'connected';
      this.emit('__state', this.state);
      this.emit('__connected');
    });
    hub.onclose(() => {
      this.state = 'disconnected';
      this.emit('__state', this.state);
    });

    const events = [
      'MessageReceived',
      'MessageEdited',
      'MessageDeleted',
      'MessagePinned',
      'MessageReactionsUpdated',
      'PollUpdated',
      'MessagesRead',
      'UserTyping',
      'UserPresenceChanged',
      'ConversationUpdated',
      'ConversationRemoved',
      'ConversationPreviewUpdated',
      // Call & Multi-User Screen-Share Events
      'ActiveCallsSnapshot',
      'ActiveCallUpdated',
      'IncomingCall',
      'CallJoined',
      'CallParticipantJoined',
      'CallParticipantLeft',
      'CallAnsweredElsewhere',
      'CallDeclined',
      'CallSignal',
      'CallMediaStateChanged',
      'CallHandRaisedChanged',
      'CallReaction',
      'CallLaserPointer',
      'CallHuddleExtended',
    ];

    events.forEach((ev) => {
      hub.on(ev, (payload: any) => this.emit(ev, payload));
    });
  }
}

export const chatSocket = new ChatSocketService();
