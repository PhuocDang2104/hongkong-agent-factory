// Compiled separately for the isolated VPC and on-premises image. No runtime credentials.
export const privateWorkspace = import.meta.env.VITE_ATOMS_PRIVATE === 'true'
export const enterpriseEnabled = import.meta.env.VITE_ATOMS_UPGRADE === 'true'
