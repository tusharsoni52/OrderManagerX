import api from './api';

export const uploadService = {
    /**
     * Uploads a file to the server.
     * @param {File} file - The file object to upload.
     * @param {(percent: number) => void} onProgress - Called with upload percentage (0-100).
     * @returns {Promise<Object>} The server response data.
     */
    uploadFile: async (file, onProgress) => {
        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await api.post('/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                onUploadProgress: (progressEvent) => {
                    if (progressEvent.total && onProgress) {
                        const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                        onProgress(Math.min(pct, 99));
                    }
                },
            });
            return response.data;
        } catch (err) {
            // Surface the server-side error message directly
            const message = err.response?.data?.error || err.message || 'Upload failed';
            throw new Error(message);
        }
    },
};
