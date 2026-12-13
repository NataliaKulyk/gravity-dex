// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./Exchange.sol";

/**
 * @title Factory
 * @dev Registry for automated market maker pools.
 * Allows users to create a pair for any two ERC-20 tokens.
 */
contract Factory {
    // Mapping from tokenA => tokenB => exchangeAddress
    mapping(address => mapping(address => address)) public getPair;
    address[] public allPairs;

    event PairCreated(address indexed token0, address indexed token1, address pair, uint);

    /**
     * @dev Deploys a new Exchange contract for a pair of tokens.
     */
    function createPair(address tokenA, address tokenB) external returns (address pair) {
        require(tokenA != tokenB, "Identical addresses");
        require(tokenA != address(0) && tokenB != address(0), "Zero address");
        require(tokenA.code.length > 0 && tokenB.code.length > 0, "Token is not a contract");
        require(getPair[tokenA][tokenB] == address(0), "Pair already exists");

        // Canonical ordering to ensure uniqueness (token0 < token1)
        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);

        // Deploy new exchange
        Exchange newExchange = new Exchange(token0, token1);
        pair = address(newExchange);

        // Update registry
        getPair[token0][token1] = pair;
        getPair[token1][token0] = pair; // Store both ways for easy lookup
        allPairs.push(pair);

        emit PairCreated(token0, token1, pair, allPairs.length);
    }

    function allPairsLength() external view returns (uint) {
        return allPairs.length;
    }
}
