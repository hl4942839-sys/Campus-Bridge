import { Injectable, inject } from '@angular/core';
import { ApiService } from '../core/api.service';
import { ChatMessage, FriendRequestRow, FriendRow, User } from '../models';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly api = inject(ApiService);

  friends() {
    return this.api.get<{ friends: FriendRow[] }>('/chat/friends');
  }

  conversation(friendId: number) {
    return this.api.get<{ friend: User; friends: FriendRow[]; messages: ChatMessage[] }>(`/chat/conversations/${friendId}`);
  }

  send(friendId: number, form: FormData) {
    return this.api.post<ChatMessage>(`/chat/conversations/${friendId}/messages`, form);
  }

  requests() {
    return this.api.get<{ incoming: FriendRequestRow[]; outgoing: FriendRequestRow[] }>('/chat/requests');
  }

  handleRequest(id: number, action: 'accept' | 'reject') {
    return this.api.post<null>(`/chat/requests/${id}/${action}`);
  }

  deleteFriend(friendId: number) {
    return this.api.delete<null>(`/chat/friends/${friendId}`);
  }

  clearHistory(friendId: number) {
    return this.api.delete<null>(`/chat/conversations/${friendId}/messages`);
  }

  report(friendId: number, payload: { reason: string; description: string }) {
    return this.api.post<null>(`/chat/friends/${friendId}/report`, payload);
  }
}
