// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";
import "./LPToken.sol";

/// @notice A local educational constant-product AMM for standard ERC-20 tokens.
contract Exchange is ReentrancyGuard {
    using SafeERC20 for IERC20;
    address public immutable token0;
    address public immutable token1;
    LPToken public immutable lpToken;
    uint256 public reserve0;
    uint256 public reserve1;
    uint256 public constant FEE_DENOMINATOR = 1000;
    uint256 public constant FEE_NUMERATOR = 3;
    uint256 public constant MINIMUM_LIQUIDITY = 1000;
    address public constant LOCKED_LIQUIDITY = address(0xdead);
    uint256 private constant MAX_RESERVE = type(uint112).max;

    event LiquidityAdded(address indexed provider, uint256 amount0, uint256 amount1, uint256 lpAmount);
    event LiquidityRemoved(address indexed provider, uint256 amount0, uint256 amount1, uint256 lpAmount);
    event Swap(address indexed user, address tokenIn, uint256 amountIn, uint256 amountOut);
    event Sync(uint256 reserve0, uint256 reserve1);

    modifier beforeDeadline(uint256 deadline) {
        require(block.timestamp <= deadline, "Transaction expired");
        _;
    }

    constructor(address _token0, address _token1) {
        require(_token0 != address(0) && _token1 != address(0), "Zero token address");
        require(_token0 != _token1, "Identical token addresses");
        require(_token0.code.length > 0 && _token1.code.length > 0, "Token is not a contract");
        IERC20(_token0).totalSupply();
        IERC20(_token1).totalSupply();
        token0 = _token0;
        token1 = _token1;
        lpToken = new LPToken();
    }

    /// @notice Maximum amounts are budgets; unused tokens stay in the wallet.
    function quoteAddLiquidity(uint256 max0, uint256 max1)
        public view returns (uint256 amount0, uint256 amount1, uint256 lpAmount)
    {
        require(max0 > 0 && max1 > 0, "Amounts must be > 0");
        require(max0 <= MAX_RESERVE && max1 <= MAX_RESERVE, "Reserve limit");
        uint256 supply = lpToken.totalSupply();
        if (supply == 0) {
            amount0 = max0;
            amount1 = max1;
            uint256 root = Math.sqrt(amount0 * amount1);
            require(root > MINIMUM_LIQUIDITY, "Insufficient liquidity minted");
            lpAmount = root - MINIMUM_LIQUIDITY;
        } else {
            uint256 optimal1 = Math.mulDiv(max0, reserve1, reserve0);
            if (optimal1 <= max1) {
                amount0 = max0;
                amount1 = optimal1;
            } else {
                amount0 = Math.mulDiv(max1, reserve0, reserve1);
                amount1 = max1;
            }
            lpAmount = Math.min(Math.mulDiv(amount0, supply, reserve0), Math.mulDiv(amount1, supply, reserve1));
        }
        require(amount0 > 0 && amount1 > 0 && lpAmount > 0, "Insufficient liquidity minted");
        require(reserve0 + amount0 <= MAX_RESERVE && reserve1 + amount1 <= MAX_RESERVE, "Reserve limit");
    }

    function addLiquidity(uint256 max0, uint256 max1, uint256 min0, uint256 min1, uint256 minLP, uint256 deadline)
        external nonReentrant beforeDeadline(deadline) returns (uint256 lpAmount)
    {
        (uint256 amount0, uint256 amount1, uint256 minted) = quoteAddLiquidity(max0, max1);
        require(amount0 >= min0 && amount1 >= min1 && minted >= minLP, "High slippage");
        bool firstDeposit = lpToken.totalSupply() == 0;
        _pull(token0, amount0);
        _pull(token1, amount1);
        reserve0 += amount0;
        reserve1 += amount1;
        if (firstDeposit) lpToken.mint(LOCKED_LIQUIDITY, MINIMUM_LIQUIDITY);
        lpToken.mint(msg.sender, minted);
        emit LiquidityAdded(msg.sender, amount0, amount1, minted);
        emit Sync(reserve0, reserve1);
        return minted;
    }

    function quoteRemoveLiquidity(uint256 lpAmount) public view returns (uint256 amount0, uint256 amount1) {
        uint256 supply = lpToken.totalSupply();
        require(lpAmount > 0 && lpAmount <= supply, "Invalid LP amount");
        amount0 = Math.mulDiv(lpAmount, reserve0, supply);
        amount1 = Math.mulDiv(lpAmount, reserve1, supply);
        require(amount0 > 0 && amount1 > 0, "Insufficient output amount");
    }

    function removeLiquidity(uint256 lpAmount, uint256 min0, uint256 min1, uint256 deadline)
        external nonReentrant beforeDeadline(deadline) returns (uint256 amount0, uint256 amount1)
    {
        (amount0, amount1) = quoteRemoveLiquidity(lpAmount);
        require(amount0 >= min0 && amount1 >= min1, "High slippage");
        lpToken.burn(msg.sender, lpAmount);
        reserve0 -= amount0;
        reserve1 -= amount1;
        _push(token0, amount0);
        _push(token1, amount1);
        emit LiquidityRemoved(msg.sender, amount0, amount1, lpAmount);
        emit Sync(reserve0, reserve1);
    }

    function getAmountOut(address tokenIn, uint256 amountIn) public view returns (uint256 amountOut) {
        require(tokenIn == token0 || tokenIn == token1, "Invalid token");
        require(amountIn > 0, "Amount must be > 0");
        (uint256 resIn, uint256 resOut) = tokenIn == token0 ? (reserve0, reserve1) : (reserve1, reserve0);
        require(resIn > 0 && resOut > 0, "Insufficient liquidity");
        require(amountIn <= MAX_RESERVE - resIn, "Reserve limit");
        uint256 inputWithFee = amountIn * (FEE_DENOMINATOR - FEE_NUMERATOR);
        amountOut = Math.mulDiv(resOut, inputWithFee, resIn * FEE_DENOMINATOR + inputWithFee);
        require(amountOut > 0, "Insufficient output amount");
    }

    function swap(address tokenIn, uint256 amountIn, uint256 minAmountOut, uint256 deadline)
        external nonReentrant beforeDeadline(deadline) returns (uint256 amountOut)
    {
        amountOut = getAmountOut(tokenIn, amountIn);
        require(amountOut >= minAmountOut, "High slippage");
        _pull(tokenIn, amountIn);
        if (tokenIn == token0) {
            reserve0 += amountIn;
            reserve1 -= amountOut;
            _push(token1, amountOut);
        } else {
            reserve1 += amountIn;
            reserve0 -= amountOut;
            _push(token0, amountOut);
        }
        emit Swap(msg.sender, tokenIn, amountIn, amountOut);
        emit Sync(reserve0, reserve1);
    }

    // Fee-on-transfer and rebasing assets are outside this accounting model.
    function _pull(address token, uint256 amount) private {
        uint256 beforeBalance = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        require(IERC20(token).balanceOf(address(this)) == beforeBalance + amount, "Unsupported token transfer");
    }

    function _push(address token, uint256 amount) private {
        uint256 poolBefore = IERC20(token).balanceOf(address(this));
        uint256 userBefore = IERC20(token).balanceOf(msg.sender);
        IERC20(token).safeTransfer(msg.sender, amount);
        require(IERC20(token).balanceOf(address(this)) + amount == poolBefore, "Unsupported token transfer");
        require(IERC20(token).balanceOf(msg.sender) == userBefore + amount, "Unsupported token transfer");
    }
}
