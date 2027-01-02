import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class SettingsService {
    /**
     * Get the settings needed to book
     * Settings
     * @returns SettingsResponse OK
     * @throws ApiError
     */
    static getSettings() {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/settings',
        });
    }
    /**
     * Change the settings (admin only)
     * Settings
     * @param requestBody
     * @returns void
     * @throws ApiError
     */
    static updateSettings(requestBody) {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/settings',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                400: `Bad Request`,
                401: `Unauthorized`,
                403: `Forbidden`,
            },
        });
    }
}
