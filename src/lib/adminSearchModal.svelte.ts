export const adminSearchModal = $state({
	open: false
});

export function openAdminSearch(): void {
	adminSearchModal.open = true;
}
