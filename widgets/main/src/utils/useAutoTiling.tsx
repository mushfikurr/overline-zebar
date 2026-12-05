import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isValidWebSocketUri, useAppSetting } from '@overline-zebar/config';

export const useAutoTiling = () => {
  const queryClient = useQueryClient();
  const [shouldUseAutoTiling] = useAppSetting('useAutoTiling');
  const [zebarWebsocketUri] = useAppSetting('zebarWebsocketUri');

  useEffect(() => {
    // Only connect to WebSocket if auto-tiling is enabled
    if (!shouldUseAutoTiling || !isValidWebSocketUri(zebarWebsocketUri)) return;

    let websocket: WebSocket;

    try {
      websocket = new WebSocket(zebarWebsocketUri);
    } catch (error) {
      console.error('Failed to open the auto-tiling WebSocket:', error);
      return;
    }

    websocket.onopen = () => {
      websocket.send('sub -e window_managed');
    };

    websocket.onmessage = async (event) => {
      try {
        const response = JSON.parse(event.data);

        if (response.messageType === 'client_response') {
          console.log(`Event subscription: ${response.success}`);
        } else if (response.messageType === 'event_subscription') {
          const tilingSize = response?.data?.managedWindow?.tilingSize;

          if (tilingSize !== null && tilingSize <= 0.5) {
            websocket.send('c toggle-tiling-direction');
          }

          queryClient.setQueryData(['tilingSize'], tilingSize);
        }
      } catch (err) {
        console.error('Error parsing WebSocket message:', err);
      }
    };

    websocket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    return () => {
      websocket.close();
    };
  }, [queryClient, zebarWebsocketUri, shouldUseAutoTiling]);

  return {
    tilingSize: queryClient.getQueryData(['tilingSize']),
    shouldUseAutoTiling,
  };
};

export default useAutoTiling;
