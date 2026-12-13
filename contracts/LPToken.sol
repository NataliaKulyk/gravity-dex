// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title LPToken
 * @dev Representation of a user's share in a specific liquidity pool.
 * Each Exchange contract will have its own LPToken associated with it.
 */
contract LPToken is ERC20 {
    address public exchange;

    modifier onlyExchange() {
        require(msg.sender == exchange, "Only exchange can mint/burn");
        _;
    }

    constructor() ERC20("DEX Liquidity Provider Token", "DEX-LP") {
        exchange = msg.sender;
    }

    /**
     * @dev Minting is restricted to the Exchange contract.
     */
    function mint(address to, uint256 amount) external onlyExchange {
        _mint(to, amount);
    }

    /**
     * @dev Burning is restricted to the Exchange contract.
     */
    function burn(address from, uint256 amount) external onlyExchange {
        _burn(from, amount);
    }
}
