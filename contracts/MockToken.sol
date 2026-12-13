// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title MockToken
 * @dev A simple ERC20 token for testing purposes with a public mint function.
 * This allows developers to easily create liquidity for testing the DEX.
 */
contract MockToken is ERC20 {
    constructor(string memory name, string memory symbol) ERC20(name, symbol) {}

    /**
     * @dev Mints tokens to a specific address.
     * In a real project, this would be restricted to an owner, but for testing it's open.
     */
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
