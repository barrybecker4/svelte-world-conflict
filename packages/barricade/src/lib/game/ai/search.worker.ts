import { handleSearchRequest, type WorkerSearchRequest } from './searchWorkerProtocol';

self.onmessage = (event: MessageEvent<WorkerSearchRequest>) => {
    handleSearchRequest(event.data, response => self.postMessage(response));
};
