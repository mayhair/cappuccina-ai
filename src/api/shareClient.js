import { request } from './http'

export function listMyShares() {
  return request('/api/v1/shares')
}

export function getChatShareStatus(chatId) {
  return request(`/api/v1/chats/${encodeURIComponent(chatId)}/share`)
}

export function createOrUpdateShare(chatId, { title } = {}) {
  return request(`/api/v1/chats/${encodeURIComponent(chatId)}/share`, {
    method: 'POST',
    body: { title: title ?? null },
  })
}

export function revokeChatShare(chatId) {
  return request(`/api/v1/chats/${encodeURIComponent(chatId)}/share`, {
    method: 'DELETE',
  })
}

export function revokeShareById(shareId) {
  return request(`/api/v1/shares/${encodeURIComponent(shareId)}`, {
    method: 'DELETE',
  })
}

export function getPublicShare(shareId) {
  return request(`/api/v1/shares/${encodeURIComponent(shareId)}`)
}

export function getSharedWebpage(shareId) {
  return request(`/api/v1/shares/${encodeURIComponent(shareId)}/webpage`)
}

export function getSharedWebpageFile(shareId, path) {
  return request(
    `/api/v1/shares/${encodeURIComponent(shareId)}/webpage/files/${path
      .split('/')
      .map(encodeURIComponent)
      .join('/')}`,
  )
}

export function continueSharedChat(shareId) {
  return request(`/api/v1/shares/${encodeURIComponent(shareId)}/continue`, {
    method: 'POST',
  })
}

export function sharedImageUrl(shareId, imageId) {
  return `/api/v1/shares/${encodeURIComponent(shareId)}/images/${encodeURIComponent(imageId)}`
}

export function sharedAttachmentUrl(shareId, attachmentId) {
  return `/api/v1/shares/${encodeURIComponent(shareId)}/attachments/${encodeURIComponent(attachmentId)}`
}

export function sharedWebpageDownloadUrl(shareId) {
  return `/api/v1/shares/${encodeURIComponent(shareId)}/webpage/download`
}

export function buildShareUrl(shareId) {
  return `${window.location.origin}/s/${encodeURIComponent(shareId)}`
}
