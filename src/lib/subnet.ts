/**
 * Placeholder types and stub for IPv4/CIDR subnetting math.
 * Full generator & validator to be implemented in the Subnetting Drill slice.
 */
export interface SubnetProblem {
  ip: string;
  cidr: number;
}

export interface SubnetSolution {
  networkId: string;
  broadcastId: string;
  firstUsable: string;
  lastUsable: string;
  wildcardMask: string;
}

export function generateSubnetProblem(): SubnetProblem {
  // TODO: Implement randomized IPv4/CIDR generator
  return { ip: "192.168.10.42", cidr: 26 };
}
