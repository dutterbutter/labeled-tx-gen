// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {ERC20Mock} from "./ERC20Mock.sol";

contract SimpleAMM {
    ERC20Mock public tokenA;
    ERC20Mock public tokenB;
    uint112 public reserveA;
    uint112 public reserveB;

    event Swap(address indexed sender, address indexed inToken, uint256 amountIn, uint256 amountOut);
    event Sync(uint112 reserveA, uint112 reserveB);

    constructor(address _a, address _b) {
        tokenA = ERC20Mock(_a);
        tokenB = ERC20Mock(_b);
    }

    function addLiquidity(uint256 amtA, uint256 amtB) external {
        require(tokenA.transferFrom(msg.sender, address(this), amtA), "TA");
        require(tokenB.transferFrom(msg.sender, address(this), amtB), "TB");
        reserveA += uint112(amtA);
        reserveB += uint112(amtB);
        emit Sync(reserveA, reserveB);
    }

    function getAmountOut(uint256 amountIn, bool aToB) public view returns (uint256) {
        require(amountIn > 0, "AMT");
        (uint112 rIn, uint112 rOut) = aToB ? (reserveA, reserveB) : (reserveB, reserveA);
        uint256 amountInWithFee = amountIn * 997;
        return (amountInWithFee * rOut) / (rIn * 1000 + amountInWithFee);
    }

    function swap(uint256 amountIn, bool aToB) external returns (uint256 amountOut) {
        if (aToB) {
            require(tokenA.transferFrom(msg.sender, address(this), amountIn), "TA_IN");
            amountOut = getAmountOut(amountIn, true);
            require(reserveB >= amountOut, "LIQ");
            tokenB.transfer(msg.sender, amountOut);
            reserveA += uint112(amountIn);
            reserveB -= uint112(amountOut);
        } else {
            require(tokenB.transferFrom(msg.sender, address(this), amountIn), "TB_IN");
            amountOut = getAmountOut(amountIn, false);
            require(reserveA >= amountOut, "LIQ");
            tokenA.transfer(msg.sender, amountOut);
            reserveB += uint112(amountIn);
            reserveA -= uint112(amountOut);
        }
        emit Swap(msg.sender, aToB ? address(tokenA) : address(tokenB), amountIn, amountOut);
        emit Sync(reserveA, reserveB);
    }
}
